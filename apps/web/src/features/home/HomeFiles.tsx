import type { HomeRecentFile } from "@tutorhub/api-client";
import { FileText } from "lucide-react";
import { Link } from "react-router";
import { useI18n } from "../../app/i18n";
import {
  fileExtension,
  FileTypeIcon,
  resolveFileVisualKind,
} from "../../components/FileTypeIcon";
import {
  formatBytes,
  homeDay,
  nearDayKey,
  sameYear,
  type HomeFormatters,
} from "./homeFormat";
import {
  HomeSection,
  LoadingLabel,
  PanelEmpty,
  PanelError,
  SkeletonRows,
} from "./HomeParts";

export function HomeFiles({
  error,
  files,
  formatters,
  loading,
  now,
  onRetry,
}: {
  error: boolean;
  files: readonly HomeRecentFile[];
  formatters: HomeFormatters;
  loading: boolean;
  now: number;
  onRetry: () => void;
}) {
  const { language, t } = useI18n();
  const title = t("home.recentFiles.title");

  let body;
  if (loading) {
    body = (
      <div className="home-panel home-files">
        <LoadingLabel />
        <SkeletonRows rows={3} />
      </div>
    );
  } else if (error) {
    body = <PanelError label={title} onRetry={onRetry} />;
  } else if (files.length === 0) {
    body = (
      <PanelEmpty
        description={t("home.recentFiles.empty")}
        icon={<FileText aria-hidden="true" />}
        title={t("home.recentFiles.emptyTitle")}
      />
    );
  } else {
    body = (
      <ul className="home-panel home-files">
        {files.map((file) => (
          <li className="home-row home-file" key={file.id}>
            <HomeFileIcon
              mediaType={file.declared_media_type}
              name={file.display_name}
            />
            <Link
              title={file.display_name}
              to={`/app/classrooms/${file.class_id}#class-files-title`}
            >
              {file.display_name}
            </Link>
            <div className="home-file__meta">
              <span title={file.class_title}>{file.class_title}</span>
              <FileTime
                formatters={formatters}
                now={now}
                updatedAt={file.updated_at}
              />
              <span>{formatBytes(file.size_bytes, language)}</span>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return <HomeSection title={title}>{body}</HomeSection>;
}

/** The hour today, the day this year, the full date before that. */
function FileTime({
  formatters,
  now,
  updatedAt,
}: {
  formatters: HomeFormatters;
  now: number;
  updatedAt: string;
}) {
  const { t } = useI18n();
  const updated = Date.parse(updatedAt);
  const today = homeDay(now, formatters);
  const day = homeDay(updated, formatters);
  const nearDay = nearDayKey(day, today);
  return (
    <time dateTime={updatedAt} title={formatters.moment.format(updated)}>
      <span className="sr-only">{t("home.recentFiles.updated")} </span>
      {day === today
        ? `${t("classSession.groupToday")}, ${formatters.agenda.time.format(updated)}`
        : nearDay
          ? t(nearDay)
          : (sameYear(day, today)
              ? formatters.monthDay
              : formatters.monthDayYear
            ).format(updated)}
    </time>
  );
}

/** The colour artwork in `/images/file-types` that names this exact format. */
function fileArtwork(name: string, mediaType: string) {
  const extension = fileExtension(name);
  switch (resolveFileVisualKind(name, mediaType)) {
    case "pdf":
      return "pdf";
    case "word":
      return "doc";
    case "excel":
      return extension === "csv" ? null : "xls";
    case "image":
      return extension === "png" || mediaType === "image/png" ? "png" : null;
    case "code":
      return extension === "html" ||
        extension === "htm" ||
        mediaType.startsWith("text/html")
        ? "html"
        : null;
    default:
      return null;
  }
}

/** Decorative; formats without artwork keep the shared colour-coded tile. */
function HomeFileIcon({
  mediaType,
  name,
}: {
  mediaType: string;
  name: string;
}) {
  const artwork = fileArtwork(name, mediaType);
  return artwork ? (
    <img
      alt=""
      decoding="async"
      height={34}
      src={`/images/file-types/${artwork}.svg`}
      width={34}
    />
  ) : (
    <FileTypeIcon fileName={name} mediaType={mediaType} />
  );
}
