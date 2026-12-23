// Uses the CLDR plural categories for Arabic, built into browsers and Node.
const pluralRules = new Intl.PluralRules("ar");

/** `count` is an integer, zero or more. */
export function ordersLabel(count: number): string {
  switch (pluralRules.select(count)) {
    case "zero": // 0
      return "لا توجد طلبات";
    case "one": // 1
      return "طلب واحد";
    case "two": // 2
      return "طلبان";
    case "few": // 3–10, 103–110, ...
      return `${count} طلبات`;
    case "many": // 11–99, 111–199, ...
      return `${count} طلبًا`;
    default: // 100–102, 200–202, ...
      return `${count} طلب`;
  }
}
