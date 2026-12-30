// Tệp classroom.go quản lý chính sách sử dụng Lavie AI theo từng lớp học, chế độ khóa giờ kiểm tra và chia sẻ câu trả lời vào hội thoại lớp.
package lavie

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

type ClassPolicy struct {
	AllowFullSolutions bool       `json:"allow_full_solutions"`
	ExamLockMode       string     `json:"exam_lock_mode"`
	ExamLockUntil      *time.Time `json:"exam_lock_until"`
	CustomInstructions *string    `json:"custom_instructions,omitempty"`
	Version            int64      `json:"version"`
}

type ClassPolicyInput struct {
	AllowFullSolutions *bool      `json:"allow_full_solutions"`
	ExamLockMode       string     `json:"exam_lock_mode"`
	ExamLockUntil      *time.Time `json:"exam_lock_until"`
	CustomInstructions string     `json:"custom_instructions"`
}

type Classroom struct {
	ID     uuid.UUID   `json:"class_id"`
	Code   string      `json:"class_code"`
	Title  string      `json:"class_title"`
	Role   string      `json:"role"`
	Policy ClassPolicy `json:"policy"`
}

type ExamLock struct {
	Mode             string    `json:"mode"`
	Until            time.Time `json:"until"`
	RemainingSeconds int       `json:"remaining_seconds"`
	ClassID          uuid.UUID `json:"class_id"`
	ClassTitle       string    `json:"class_title"`
}

var (
	ErrExamLocked         = errors.New("Lavie exam lock")
	ErrClassSolveDisabled = errors.New("full solutions disabled by class policy")
	ErrPolicyVersion      = errors.New("stale Lavie class policy")
)

type lockedError struct{ seconds int }

func (e lockedError) Error() string { return ErrExamLocked.Error() }
func (e lockedError) Unwrap() error { return ErrExamLocked }
func ExamRetryAfter(err error) (int, bool) {
	var lock lockedError
	ok := errors.As(err, &lock)
	return lock.seconds, ok
}

// A teacher at organization level can be enrolled as a student in another
// class. Resolve the classroom role independently for each active class.
const classroomRows = `SELECT c.id,c.code,c.title,
 CASE WHEN $3='org_admin' OR c.owner_user_id=$2 OR e.class_role IN ('co_teacher','teaching_assistant') THEN 'staff' ELSE 'student' END,
 coalesce(p.allow_full_solutions,true),coalesce(p.exam_lock_mode,'off'),p.exam_lock_until,coalesce(p.custom_instructions,''),coalesce(p.version,1)
 FROM tutorhub.classes c LEFT JOIN tutorhub.class_enrollments e ON e.tenant_id=c.tenant_id AND e.class_id=c.id AND e.user_id=$2 AND e.status='active'
 LEFT JOIN tutorhub.lavie_class_policies p ON p.tenant_id=c.tenant_id AND p.class_id=c.id
 WHERE c.tenant_id=$1 AND c.status='active' AND ($3='org_admin' OR c.owner_user_id=$2 OR e.class_role IN ('co_teacher','teaching_assistant','student'))`

func scanClassroom(row pgx.Row) (c Classroom, err error) {
	err = row.Scan(&c.ID, &c.Code, &c.Title, &c.Role, &c.Policy.AllowFullSolutions, &c.Policy.ExamLockMode, &c.Policy.ExamLockUntil, &c.Policy.CustomInstructions, &c.Policy.Version)
	if errors.Is(err, pgx.ErrNoRows) {
		err = ErrMissing
	}
	return
}

// Resolve the class before disclosing even a disabled feature. Run admission
// checks it again under the same lock as policy publication. Historical thread
// reads use only owner scope, including after enrollment ends.
func concealClassTarget(ctx context.Context, tx pgx.Tx, a Actor, role string, r target) error {
	if r.class == nil && (!r.runClass || r.thread == nil && r.clientThread == nil) {
		return nil
	}
	var visible bool
	err := tx.QueryRow(ctx, `WITH requested(class_id) AS (
	 SELECT $4::uuid UNION ALL
	 SELECT th.class_id FROM tutorhub.lavie_threads th WHERE $5 AND th.tenant_id=$1 AND th.owner_user_id=$2
	  AND (($6::uuid IS NOT NULL AND th.id=$6) OR ($6::uuid IS NULL AND th.client_thread_id=$7))
	), visible AS (`+classroomRows+`)
	 SELECT NOT EXISTS (SELECT FROM requested r WHERE r.class_id IS NOT NULL AND NOT EXISTS (SELECT FROM visible v WHERE v.id=r.class_id))`,
		a.Tenant, a.User, role, r.class, r.runClass, r.thread, r.clientThread).Scan(&visible)
	if err != nil {
		return err
	}
	if !visible {
		return ErrMissing
	}
	return nil
}

func classroomAt(ctx context.Context, tx pgx.Tx, a Actor, role string, id uuid.UUID) (Classroom, error) {
	// Match the class-file authority order. Keep the active class and any
	// enrollment used for authorization stable through the protected mutation.
	var active uuid.UUID
	err := tx.QueryRow(ctx, `SELECT id FROM tutorhub.classes WHERE tenant_id=$1 AND id=$2 AND status='active' FOR SHARE`, a.Tenant, id).Scan(&active)
	if errors.Is(err, pgx.ErrNoRows) {
		return Classroom{}, ErrMissing
	}
	if err != nil {
		return Classroom{}, err
	}
	if _, err = tx.Exec(ctx, `SELECT id FROM tutorhub.class_enrollments WHERE tenant_id=$1 AND class_id=$2 AND user_id=$3 FOR SHARE`, a.Tenant, id, a.User); err != nil {
		return Classroom{}, err
	}
	return scanClassroom(tx.QueryRow(ctx, classroomRows+" AND c.id=$4", a.Tenant, a.User, role, id))
}

func publicPolicy(c Classroom) ClassPolicy {
	if c.Role != "staff" {
		c.Policy.CustomInstructions = nil
	}
	return c.Policy
}

func (s *Store) ListClasses(ctx context.Context, a Actor) ([]Classroom, error) {
	items := []Classroom{}
	err := s.scoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, role string) error {
		rows, err := tx.Query(ctx, classroomRows+" ORDER BY c.title,c.id", a.Tenant, a.User, role)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			c, e := scanClassroom(rows)
			if e != nil {
				return e
			}
			c.Policy = publicPolicy(c)
			items = append(items, c)
		}
		return rows.Err()
	})
	return items, err
}

func (s *Store) ClassPolicy(ctx context.Context, a Actor, id uuid.UUID) (p ClassPolicy, err error) {
	err = s.scoped(ctx, a, target{class: &id}, func(ctx context.Context, tx pgx.Tx, role string) error {
		c, e := classroomAt(ctx, tx, a, role, id)
		p = publicPolicy(c)
		return e
	})
	return
}

func validClassText(text string, limit int) bool {
	return utf8.ValidString(text) && len(text) <= limit && !strings.ContainsFunc(text, func(c rune) bool {
		return unicode.IsControl(c) && c != '\r' && c != '\n' && c != '\t'
	})
}

func (s *Service) UpdateClassPolicy(ctx context.Context, a Actor, id uuid.UUID, expected int64, in ClassPolicyInput) (out ClassPolicy, err error) {
	if expected < 1 || in.AllowFullSolutions == nil || !validClassText(in.CustomInstructions, 2048) ||
		(in.ExamLockMode != "off" && in.ExamLockMode != "locked" && in.ExamLockMode != "hints_only") || (in.ExamLockMode == "off") != (in.ExamLockUntil == nil) {
		return out, ErrInvalid
	}
	if in.CustomInstructions != "" {
		current, e := s.ClassPolicy(ctx, a, id)
		if e != nil {
			return out, e
		}
		if current.CustomInstructions == nil {
			return out, ErrForbidden
		}
		in.CustomInstructions = newScrubber(a.PrivateValues).clean(in.CustomInstructions)
		if !validClassText(in.CustomInstructions, 2048) {
			return out, ErrInvalid
		}
		result, e := s.checkInput(ctx, in.CustomInstructions, a.PrivateValues, nil)
		if e != nil {
			return out, ErrUnavailable
		}
		if result.Blocked {
			return out, ErrInvalid
		}
	}
	err = s.scoped(ctx, a, target{class: &id}, func(ctx context.Context, tx pgx.Tx, role string) error {
		// Serialize publication with run admission, including the first policy
		// for a class where there is no policy row to lock.
		if e := budgetLock(ctx, tx); e != nil {
			return e
		}
		c, e := classroomAt(ctx, tx, a, role, id)
		if e != nil {
			return e
		}
		if c.Role != "staff" {
			return ErrForbidden
		}
		if c.Policy.Version != expected {
			return ErrPolicyVersion
		}
		return tx.QueryRow(ctx, `INSERT INTO tutorhub.lavie_class_policies
		 (tenant_id,class_id,allow_full_solutions,exam_lock_mode,exam_lock_until,custom_instructions,version,updated_by_user_id)
		 VALUES($1,$2,$3,$4,$5,$6,$7+1::bigint,$8) ON CONFLICT(tenant_id,class_id) DO UPDATE SET
		 allow_full_solutions=excluded.allow_full_solutions,exam_lock_mode=excluded.exam_lock_mode,exam_lock_until=excluded.exam_lock_until,
		 custom_instructions=excluded.custom_instructions,version=excluded.version,updated_by_user_id=excluded.updated_by_user_id,updated_at=clock_timestamp()
		 RETURNING allow_full_solutions,exam_lock_mode,exam_lock_until,custom_instructions,version`,
			a.Tenant, id, *in.AllowFullSolutions, in.ExamLockMode, in.ExamLockUntil, in.CustomInstructions, expected, a.User).
			Scan(&out.AllowFullSolutions, &out.ExamLockMode, &out.ExamLockUntil, &out.CustomInstructions, &out.Version)
	})
	return
}

func activeExam(ctx context.Context, tx pgx.Tx, a Actor, role string) (*ExamLock, error) {
	if policy.OrganizationRole(role) == policy.OrganizationRoleAdmin {
		return nil, nil
	}
	var lock ExamLock
	err := tx.QueryRow(ctx, `WITH instant AS MATERIALIZED (SELECT clock_timestamp() AS ts)
	 SELECT p.exam_lock_mode,p.exam_lock_until,ceil(extract(epoch FROM p.exam_lock_until-ts))::bigint,c.id,c.title
	 FROM tutorhub.class_enrollments e JOIN tutorhub.classes c ON c.tenant_id=e.tenant_id AND c.id=e.class_id
	 JOIN tutorhub.lavie_class_policies p ON p.tenant_id=e.tenant_id AND p.class_id=e.class_id CROSS JOIN instant
	 WHERE e.tenant_id=$1 AND e.user_id=$2 AND e.status='active' AND e.class_role='student' AND c.owner_user_id<>$2 AND c.status='active'
	  AND p.exam_lock_mode IN ('locked','hints_only') AND p.exam_lock_until>ts
	 ORDER BY (p.exam_lock_mode='locked') DESC,p.exam_lock_until DESC,c.id LIMIT 1`, a.Tenant, a.User).
		Scan(&lock.Mode, &lock.Until, &lock.RemainingSeconds, &lock.ClassID, &lock.ClassTitle)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &lock, err
}

func enforceClassPolicy(lock *ExamLock, class Classroom, mode string) (hintsOnly bool, err error) {
	if lock != nil && lock.Mode == "locked" {
		return false, lockedError{lock.RemainingSeconds}
	}
	hintsOnly = lock != nil && lock.Mode == "hints_only" || policy.ClassRole(class.Role) == policy.ClassRoleStudent && !class.Policy.AllowFullSolutions
	if hintsOnly && mode == "solve" {
		return true, ErrClassSolveDisabled
	}
	return hintsOnly, nil
}
