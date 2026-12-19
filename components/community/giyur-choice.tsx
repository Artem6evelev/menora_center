export type GiyurChoiceValue = "advanced" | "completed" | "";
export default function GiyurChoice({
  value,
  onChange,
}: {
  value: GiyurChoiceValue;
  onChange: (value: GiyurChoiceValue) => void;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="font-bold">Укажите этап гиюра *</legend>
      {(["advanced", "completed"] as const).map((stage) => (
        <label
          key={stage}
          className="flex items-center gap-3 rounded-2xl border p-4 cursor-pointer"
        >
          <input
            type="radio"
            className="accent-[#FFB800]"
            name="giyurStage"
            required
            value={stage}
            checked={stage === value}
            onChange={() => onChange(stage)}
          />
          {stage === "advanced"
            ? "Нахожусь на продвинутом этапе гиюра"
            : "Гиюр завершён"}
        </label>
      ))}
    </fieldset>
  );
}
