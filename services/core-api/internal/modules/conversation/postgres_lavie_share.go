package conversation

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
)

// Copy a single committed source version using an MVCC snapshot. Purging
// private history needs no conversation locks and cannot invalidate the copy.
func insertLavieShare(ctx context.Context, tx pgx.Tx, access AccessContext, conversationID, messageID uuid.UUID, send lavieShareSend) error {
	in := send.input
	detail := LavieMessageShareDetail{}
	clean := func(value string) string { return lavie.ScrubShareText(value, send.privateValues) }
	detail.StudentNote = clean(in.Note)
	var err error
	if turn := in.Turn; turn != nil {
		detail.ShareKind = "turn"
		detail.Title = "Hỏi đáp với Lavie"
		var question, answer string
		err = tx.QueryRow(ctx, `SELECT th.class_id, a.mode, q.content, a.content
FROM tutorhub.lavie_threads th JOIN tutorhub.lavie_messages a
    ON (a.tenant_id,a.owner_user_id,a.thread_id) = (th.tenant_id,th.owner_user_id,th.id)
JOIN tutorhub.lavie_messages q ON (q.tenant_id,q.owner_user_id,q.thread_id,q.id) =
    (a.tenant_id,a.owner_user_id,a.thread_id,a.parent_message_id)
WHERE th.tenant_id=$1 AND th.owner_user_id=$2 AND th.id=$3 AND th.hidden_at IS NULL
    AND a.id=$4 AND a.role='assistant' AND a.status IN ('complete','interrupted') AND q.role='user'`,
			access.TenantID, access.ActorID, turn.ThreadID, turn.AssistantMessageID).Scan(&detail.ClassID, &detail.Mode, &question, &answer)
		if err == nil {
			question, answer = clean(question), clean(answer)
			if len(question) > 16384 || len(answer) > 65536 {
				return ErrInvalidInput
			}
			detail.QuestionText, detail.AnswerText = &question, &answer
		}
	} else {
		a := in.Artifact
		detail.ShareKind = "artifact"
		// A valid artifact can finish before moderation of the rest of a
		// streaming reply. Wait for a terminal verdict before copying it.
		err = tx.QueryRow(ctx, `SELECT th.class_id, v.title, ar.artifact_key, v.artifact_type,
    v.language, v.version, v.content, v.sha256
FROM tutorhub.lavie_threads th JOIN tutorhub.lavie_artifacts ar
    ON (ar.tenant_id,ar.owner_user_id,ar.thread_id) = (th.tenant_id,th.owner_user_id,th.id)
JOIN tutorhub.lavie_artifact_versions v ON (v.tenant_id,v.owner_user_id,v.thread_id,v.artifact_id) =
    (ar.tenant_id,ar.owner_user_id,ar.thread_id,ar.id)
JOIN tutorhub.lavie_messages msg ON (msg.tenant_id,msg.owner_user_id,msg.thread_id,msg.id) =
    (v.tenant_id,v.owner_user_id,v.thread_id,v.message_id)
WHERE th.tenant_id=$1 AND th.owner_user_id=$2 AND th.id=$3 AND th.hidden_at IS NULL
    AND ar.id=$4 AND v.version=$5 AND v.valid AND msg.role='assistant' AND msg.status IN ('complete','interrupted','failed')`,
			access.TenantID, access.ActorID, a.ThreadID, a.ArtifactID, a.Version).Scan(&detail.ClassID, &detail.Title,
			&detail.ArtifactKey, &detail.ArtifactType, &detail.ArtifactLanguage, &detail.ArtifactVersion, &detail.ArtifactContent, &detail.ArtifactSHA256)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrMessageNotFound
	}
	if err != nil {
		return safeMessageStoreError("resolve private Lavie share", err)
	}
	_, err = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_message_shares
    (tenant_id,conversation_id,message_id,shared_by_user_id,class_id,share_kind,title,student_note,
     mode,question_text,answer_text,artifact_key,artifact_type,artifact_language,artifact_version,artifact_content,artifact_sha256)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
		access.TenantID, conversationID, messageID, access.ActorID, detail.ClassID, detail.ShareKind, detail.Title, detail.StudentNote,
		detail.Mode, detail.QuestionText, detail.AnswerText, detail.ArtifactKey, detail.ArtifactType, detail.ArtifactLanguage, detail.ArtifactVersion, detail.ArtifactContent, detail.ArtifactSHA256)
	if err != nil {
		return safeMessageStoreError("insert Lavie snapshot", err)
	}
	return nil
}

const activeShareFrom = ` FROM tutorhub.lavie_message_shares s
JOIN tutorhub.messages m ON (m.tenant_id,m.conversation_id,m.id) = (s.tenant_id,s.conversation_id,s.message_id)
WHERE m.state='active' AND s.tenant_id=$1 AND s.conversation_id=$2 AND `

func loadLavieShareSummaries(ctx context.Context, tx pgx.Tx, tenantID, conversationID uuid.UUID, ids []uuid.UUID, items []Message) error {
	rows, err := tx.Query(ctx, `SELECT s.message_id,s.share_kind,s.title,s.student_note,s.class_id,s.artifact_type,s.artifact_version`+
		activeShareFrom+`s.message_id=ANY($3::uuid[])`, tenantID, conversationID, ids)
	if err != nil {
		return safeMessageStoreError("read Lavie share summaries", err)
	}
	defer rows.Close()
	summaries := make(map[uuid.UUID]*LavieMessageShareSummary, len(ids))
	for rows.Next() {
		var id uuid.UUID
		var s LavieMessageShareSummary
		if err := rows.Scan(&id, &s.ShareKind, &s.Title, &s.StudentNote, &s.ClassID, &s.ArtifactType, &s.ArtifactVersion); err != nil {
			return safeMessageStoreError("scan Lavie share summary", err)
		}
		summaries[id] = &s
	}
	if err := rows.Err(); err != nil {
		return err
	}
	for i := range items {
		items[i].LavieShare = summaries[items[i].ID]
	}
	return nil
}

func (r *PostgresRepository) lavieShareConversation(ctx context.Context, tenantID, messageID uuid.UUID) (uuid.UUID, error) {
	ctx, cancel := context.WithTimeout(ctx, r.queryTimeout)
	defer cancel()
	tx, err := r.database.Begin(ctx)
	if err != nil {
		return uuid.Nil, err
	}
	defer rollback(tx)
	var id uuid.UUID
	err = tx.QueryRow(ctx, `SELECT conversation_id FROM tutorhub.messages
WHERE tenant_id=$1 AND id=$2 AND state='active'`, tenantID, messageID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, ErrMessageNotFound
	}
	if err != nil {
		return uuid.Nil, err
	}
	return id, tx.Commit(ctx)
}

func loadLavieShareDetail(ctx context.Context, tx pgx.Tx, access AccessContext, conversationID, messageID uuid.UUID, d *LavieMessageShareDetail) error {
	err := tx.QueryRow(ctx, `SELECT s.share_kind,s.title,s.student_note,s.class_id,s.artifact_type,s.artifact_version,
s.mode,s.question_text,s.answer_text,s.artifact_key,s.artifact_language,s.artifact_content,s.artifact_sha256`+
		activeShareFrom+`s.message_id=$3 AND `+notHiddenByViewer("m", "$4"), access.TenantID, conversationID, messageID, access.ActorID).Scan(&d.ShareKind, &d.Title, &d.StudentNote,
		&d.ClassID, &d.ArtifactType, &d.ArtifactVersion, &d.Mode, &d.QuestionText, &d.AnswerText, &d.ArtifactKey, &d.ArtifactLanguage, &d.ArtifactContent, &d.ArtifactSHA256)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrMessageNotFound
	}
	return err
}
