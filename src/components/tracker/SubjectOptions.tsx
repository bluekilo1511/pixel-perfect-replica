import React from "react";
import { studySubjectOptionGroups } from "@/lib/tracker/combos";

/**
 * <option>s cho ô chọn môn: môn thường + nhóm KHTN / LS&ĐL có môn lẻ bên trong.
 * Giữ được cả giá trị đang chọn nếu nó không còn trong danh sách.
 */
export const SubjectOptions: React.FC<{
  subjects: string[];
  prefix?: string;
  current?: string | undefined;
}> = ({ subjects, prefix = "", current }) => {
  const groups = studySubjectOptionGroups(subjects);
  const all = new Set(groups.flatMap((g) => g.options.map((o) => o.value)));
  return (
    <>
      {current && !all.has(current) && (
        <option value={current}>
          {prefix}
          {current}
        </option>
      )}
      {groups.map((g) =>
        g.label === null ? (
          g.options.map((o) => (
            <option key={o.value} value={o.value}>
              {prefix}
              {o.label}
            </option>
          ))
        ) : (
          <optgroup key={g.label} label={`${g.label} — chọn môn lẻ để đếm giờ riêng`}>
            {g.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ),
      )}
    </>
  );
};
