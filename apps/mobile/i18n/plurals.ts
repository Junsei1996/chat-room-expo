/**
 * Fallback cardinal plural rules for the interface languages, installed only when the JS engine
 * has no Intl.PluralRules (i18next needs it to pick `_one`, `_few`... keys; without it every
 * language would get English one/other). Integers only, which is all the app counts.
 * Rules from CLDR: https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html
 */
type Category = "zero" | "one" | "two" | "few" | "many" | "other";

const RULES: Record<string, { categories: Category[]; select: (n: number) => Category }> = {
  // en, es, ur, tr (and the default): 1 is "one".
  default: { categories: ["one", "other"], select: (n) => (n === 1 ? "one" : "other") },
  // fr, hi, fa: 0 and 1 are both "one".
  fr: { categories: ["one", "other"], select: (n) => (n === 0 || n === 1 ? "one" : "other") },
  hi: { categories: ["one", "other"], select: (n) => (n === 0 || n === 1 ? "one" : "other") },
  fa: { categories: ["one", "other"], select: (n) => (n === 0 || n === 1 ? "one" : "other") },
  ar: {
    categories: ["zero", "one", "two", "few", "many", "other"],
    select: (n) => {
      const mod100 = n % 100;
      if (n === 0) return "zero";
      if (n === 1) return "one";
      if (n === 2) return "two";
      if (mod100 >= 3 && mod100 <= 10) return "few";
      if (mod100 >= 11 && mod100 <= 99) return "many";
      return "other";
    },
  },
};

class FallbackPluralRules {
  private rule: (typeof RULES)[string];
  private locale: string;

  constructor(locale?: string | string[]) {
    const tag = (Array.isArray(locale) ? locale[0] : locale) ?? "en";
    this.locale = tag;
    this.rule = RULES[tag.split(/[-_]/)[0].toLowerCase()] ?? RULES.default;
  }

  select(value: number) {
    return this.rule.select(Math.abs(Math.trunc(value)));
  }

  resolvedOptions() {
    return { locale: this.locale, pluralCategories: this.rule.categories, type: "cardinal" };
  }

  static supportedLocalesOf(locales: string | string[]) {
    return Array.isArray(locales) ? locales : [locales];
  }
}

export function installPluralRulesFallback() {
  if (typeof Intl === "undefined" || typeof Intl.PluralRules === "function") return;
  (Intl as unknown as { PluralRules: unknown }).PluralRules = FallbackPluralRules;
}
