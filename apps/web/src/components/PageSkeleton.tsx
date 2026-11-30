import { Skeleton, SkeletonGroup } from "@tutorhub/ui";
import { useI18n } from "../app/i18n";

const CARD_COUNT = 3;
const ROW_COUNT = 4;

/**
 * LOADING-UX-01: placeholder for the page area while a page inside the shell
 * is loading. The sidebar stays put; only the content area shows the shape of
 * a page (heading, toolbar, cards, rows). It fades in after a short delay so
 * fast loads never flash it.
 */
export function PageSkeleton() {
  const { t } = useI18n();

  return (
    <div className="page-content page-skeleton">
      <SkeletonGroup label={t("app.loadingPage")}>
        <div className="page-skeleton__heading">
          <Skeleton height={12} width={96} />
          <Skeleton height={28} width="min(320px, 70%)" />
          <Skeleton height={14} width="min(480px, 90%)" />
        </div>
        <div className="page-skeleton__toolbar">
          <Skeleton height={36} width={128} />
          <Skeleton height={36} width={96} />
          <Skeleton
            className="page-skeleton__toolbar-end"
            height={36}
            width={176}
          />
        </div>
        <div className="page-skeleton__cards">
          {Array.from({ length: CARD_COUNT }, (_, index) => (
            <div className="page-skeleton__card" key={index}>
              <Skeleton height={14} width="58%" />
              <Skeleton height={12} width="92%" />
              <Skeleton height={12} width="74%" />
            </div>
          ))}
        </div>
        <div className="page-skeleton__rows">
          {Array.from({ length: ROW_COUNT }, (_, index) => (
            <div className="page-skeleton__row" key={index}>
              <Skeleton className="page-skeleton__avatar" />
              <div className="page-skeleton__row-text">
                <Skeleton height={13} width={`${48 - index * 6}%`} />
                <Skeleton height={11} width={`${72 - index * 8}%`} />
              </div>
            </div>
          ))}
        </div>
      </SkeletonGroup>
    </div>
  );
}
