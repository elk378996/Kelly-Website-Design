import Link from "next/link";

const ERRORS: Record<string, string> = {
  date: "Choose a real date.",
  scale: "Use one of the choices for each score.",
  color: "Choose a mucus color from the list.",
  weight: "Enter weight in pounds, between 40 and 500.",
  temp: "Enter temperature in Fahrenheit, for example 98.6.",
  sleep: "Enter sleep hours between 0 and 24.",
  routine: "Name the treatment and add at least one time.",
  med: "Check the medicine name, times, and dates.",
  lung: "Enter a date, clinic or home, and at least one lung number.",
  food: "Add a name, calories, and salt or sodium.",
  meal: "Add at least one food with calories and sodium before saving.",
  photo: "That photo couldn't be read. Try the camera or a JPEG.",
  enzymes: "Enter capsules as a whole number from 0 to 30.",
  question: "Write the question you want to ask.",
  history: "Check the name, date, and notes.",
  settings: "Check the timezone, goals, and check-in time.",
  email: "Enter a full email address.",
  owner: "Only the owner can do that.",
  confirm: "Type the confirmation exactly to continue.",
};

export function FormNote({ code, saved }: { code?: string; saved?: boolean }) {
  if (saved) return <p className="banner ok">Saved.</p>;
  const message = code ? ERRORS[code] : "";
  if (!message) return null;
  return <p className="error" role="alert">{message}</p>;
}

export function Scale({ name, legend, labels, value }: { name: string; legend: string; labels: string[]; value: number | null }) {
  return (
    <fieldset className="scale">
      <legend>{legend}</legend>
      <div className="choices">
        {labels.map((label, index) => (
          <label className="choice" key={label}>
            <input type="radio" name={name} value={index} defaultChecked={value === index} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RangeLinks({ base, range }: { base: string; range: number }) {
  return (
    <div className="seg">
      {[7, 30, 90].map((days) => (
        <Link key={days} href={`${base}?range=${days}`} className={range === days ? "on" : ""}>{days} days</Link>
      ))}
    </div>
  );
}

export function rangeOf(value: string | undefined): 7 | 30 | 90 {
  if (value === "7" || value === "90") return Number(value) as 7 | 90;
  return 30;
}
