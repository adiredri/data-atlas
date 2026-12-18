// ISO 3166-1 alpha-2 codes for the profile country list. The Hebrew names come from the browser (Intl.DisplayNames), so no names live here.
const CODES =
  'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI XK KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG KP MK NO OM PK PW PS PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');

export const COUNTRY_PATTERN = /^[A-Z]{2}$/;

let names: Intl.DisplayNames | null | undefined;
/** Hebrew name of a country code; the code itself when the browser has no name for it. */
export function countryName(code: string): string {
  if (names === undefined) {
    try {
      names = new Intl.DisplayNames(['he'], { type: 'region' });
    } catch {
      names = null;
    }
  }
  try {
    return names?.of(code) || code;
  } catch {
    return code;
  }
}

/** Every country as `{code, name}`, Israel first, the rest in Hebrew alphabetical order. A stored code that is not in the list is kept. */
export function countryOptions(current?: string | null): { code: string; name: string }[] {
  const codes = current && COUNTRY_PATTERN.test(current) && !CODES.includes(current) ? [...CODES, current] : CODES;
  const all = codes.map((code) => ({ code, name: countryName(code) }));
  const rest = all.filter((c) => c.code !== 'IL').sort((a, b) => a.name.localeCompare(b.name, 'he'));
  return [{ code: 'IL', name: countryName('IL') }, ...rest];
}
