import type { LavieClass } from "@tutorhub/api-client";
import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@tutorhub/ui";
import {
  Check,
  ChevronDown,
  Lock,
  MessagesSquare,
  RefreshCw,
  School,
} from "lucide-react";
import { useState } from "react";
import { useI18n } from "../../app/i18n";
import { classLockActive } from "./lavieClassModel";

/**
 * LAVIE-04B: which class a new conversation belongs to. "Free chat" is the
 * default; a class can only be picked before the first question, after
 * which the conversation stays with it. LAVIE-UI-REDESIGN-01: a quiet ghost
 * trigger in the tray joined under the composer ("Project or folder ▾").
 */

const FREE = "free";

export interface LavieClassPickerProps {
  classes: readonly LavieClass[] | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  value: string | null;
  onChange: (classID: string | null) => void;
}

function classLabel(classroom: Pick<LavieClass, "class_code" | "class_title">) {
  return classroom.class_code
    ? `${classroom.class_title} · ${classroom.class_code}`
    : classroom.class_title;
}

export function LavieClassPicker({
  classes,
  failed,
  loading,
  onChange,
  onRetry,
  value,
}: LavieClassPickerProps) {
  const { t } = useI18n();
  const [now] = useState(() => Date.now());
  const selected = classes?.find((item) => item.class_id === value) ?? null;

  if (failed && !classes) {
    return (
      <div className="lavie-class-picker" data-state="error">
        <span className="lavie-class-picker__note" role="status">
          {t("lavie.classesError")}
        </span>
        <button className="lavie-pill" onClick={onRetry} type="button">
          <RefreshCw aria-hidden="true" />
          {t("lavie.retry")}
        </button>
      </div>
    );
  }

  return (
    <div className="lavie-class-picker">
      <Menu modal={false}>
        <MenuTrigger asChild>
          <button
            aria-busy={loading || undefined}
            aria-label={t("lavie.classPickerLabel", {
              class: selected ? classLabel(selected) : t("lavie.classFree"),
            })}
            className="lavie-class-picker__trigger"
            data-class={selected ? "true" : undefined}
            disabled={loading}
            type="button"
          >
            {selected ? (
              <School aria-hidden="true" />
            ) : (
              <MessagesSquare aria-hidden="true" />
            )}
            <span className="lavie-class-picker__value">
              {loading
                ? t("lavie.classesLoading")
                : selected
                  ? classLabel(selected)
                  : t("lavie.classFree")}
            </span>
            <ChevronDown
              aria-hidden="true"
              className="lavie-composer__chevron"
            />
          </button>
        </MenuTrigger>
        <MenuContent
          align="start"
          className="conversation-row-menu lavie-menu lavie-class-menu"
          side="bottom"
        >
          <MenuLabel>{t("lavie.classPickerTitle")}</MenuLabel>
          <MenuRadioGroup
            onValueChange={(next) => onChange(next === FREE ? null : next)}
            value={value ?? FREE}
          >
            <MenuRadioItem value={FREE}>
              <span className="lavie-mode-option">
                <span className="lavie-mode-option__title">
                  <MessagesSquare aria-hidden="true" />
                  {t("lavie.classFree")}
                </span>
                <span className="lavie-mode-option__description">
                  {t("lavie.classFreeDescription")}
                </span>
              </span>
              <Check aria-hidden="true" className="lavie-menu__check" />
            </MenuRadioItem>
            {(classes ?? []).map((classroom) => {
              const locked = classLockActive(classroom, now);
              return (
                <MenuRadioItem
                  key={classroom.class_id}
                  value={classroom.class_id}
                >
                  <span className="lavie-mode-option">
                    <span className="lavie-mode-option__title">
                      <School aria-hidden="true" />
                      <span className="lavie-class-menu__name">
                        {classLabel(classroom)}
                      </span>
                    </span>
                    <span className="lavie-mode-option__description">
                      {classroom.role === "staff"
                        ? t("lavie.classRoleStaff")
                        : t("lavie.classRoleStudent")}
                      {locked && (
                        <span className="lavie-class-menu__lock">
                          <Lock aria-hidden="true" />
                          {classroom.policy.exam_lock_mode === "locked"
                            ? t("lavie.classLockLocked")
                            : t("lavie.classLockHints")}
                        </span>
                      )}
                    </span>
                  </span>
                  <Check aria-hidden="true" className="lavie-menu__check" />
                </MenuRadioItem>
              );
            })}
          </MenuRadioGroup>
          {classes && classes.length === 0 && (
            <p className="lavie-mode-menu__note">{t("lavie.classesEmpty")}</p>
          )}
        </MenuContent>
      </Menu>
    </div>
  );
}
