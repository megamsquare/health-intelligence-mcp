// Patients never see medicine names or doses, and only ever their own country's phone numbers.

// The endings the WHO gives generic names (INN stems), so new medicines of a known kind are caught too.
const MEDICINE_STEMS = [
  // infections
  'cillin', 'cycline', 'micin', 'mycin', 'floxacin', 'penem', 'bactam', 'nidazole', 'conazole', 'bendazole', 'fungin',
  'oxazole', 'zolid', '[a-z]{3}quine', 'antrine', 'quantel', 'nectin', 'mectin', 'vudine', 'citabine', 'bufan', '[a-z]{3}vir', 'virine', 'virenz',
  // heart, blood and hormones
  '[a-z]{3}pril', 'sartan', 'vastatin', '[a-z]{2}olol', 'dipine', 'thiazide', '[a-z]semide', 'fibrate', 'parin', 'xaban', 'gatran', 'grel(?:or)?', 'teplase',
  'gliptin', 'gliflozin', 'glutide', 'formin', 'glitazone', 'gli[a-z]+ide', 'estradiol', 'gestrel', 'gest(?:er)?one',
  // breathing, pain, allergy and inflammation
  '(?<!choles)terol', 'butamol', 'tropium', 'lukast', '[a-z]profen', 'coxib', 'fenac', 'triptan', 'fentanil', 'codone', 'morphone', '(?:o|iva|tra)caine',
  'methasone', 'nisolone', 'nisone', 'cortisone', 'tidine', '[a-z]prazole', 'setron', 'dronate',
  // mind and nerves
  'azepam', 'zolam', 'oxetine', 'triptyline', 'azepine', 'peridol', 'apine', 'peridone', 'barbital', 'phenidate',
  // cancer and immunity
  '[a-z]{3}mab', '[a-z]{2}tinib', 'platin', 'rubicin', 'taxel', 'trexate', 'poetin', 'nercept', 'bercept', 'tacept', 'ciclib', 'zomib',
];

// Common medicines whose names follow no pattern, and brand names that appear in health pages.
const MEDICINE_NAMES = [
  'paracetamol', 'acetaminophen', 'aspirin', 'ibuprofen', 'naproxen', 'codeine', 'morphine', 'tramadol', 'methadone', 'buprenorphine', 'naloxone',
  'warfarin', 'digoxin', 'amiodarone', 'clonidine', 'methyldopa', 'hydralazine', 'spironolactone', 'glyceryl trinitrate', 'GTN', 'nitroglycerin', 'isosorbide',
  'levothyroxine', 'carbimazole', 'oxytocin', 'misoprostol', 'mifepristone', 'magnesium sulfate', 'magnesium sulphate', 'tranexamic acid', 'letrozole', 'tamoxifen', 'clomiphene',
  'adrenaline', 'epinephrine', 'EpiPen', 'theophylline', 'aminophylline', 'cetirizine', 'loratadine', 'chlorphenamine', 'chlorpheniramine', 'promethazine',
  'loperamide', 'bismuth subsalicylate', 'metoclopramide', 'domperidone', 'hyoscine', 'lactulose', 'senna',
  'lithium', 'valproate', 'valproic acid', 'phenytoin', 'lamotrigine', 'levetiracetam', 'gabapentin', 'pregabalin', 'sertraline', 'citalopram', 'escitalopram', 'chlorpromazine',
  'hydroxyurea', 'hydroxycarbamide', 'allopurinol', 'colchicine', 'ciclosporin', 'cyclosporine', 'tacrolimus', 'interferon alfa', 'interferon beta', 'ribavirin',
  'quinine', 'artemether', 'artesunate', 'artemisinin', 'dihydroartemisinin', 'lumefantrine', 'pyrimethamine', 'sulfadoxine', 'atovaquone', 'proguanil', 'Coartem', 'Malarone',
  'isoniazid', 'rifampicin', 'rifampin', 'rifapentine', 'pyrazinamide', 'ethambutol', 'bedaquiline', 'pretomanid', 'dapsone', 'clofazimine', 'nitrofurantoin', 'trimethoprim', 'chloramphenicol', 'co-trimoxazole', 'co-amoxiclav', 'amoxiclav', 'fosfomycin', 'colistin',
  'tenofovir', 'Paxlovid', 'Tamiflu', 'Ozempic', 'Wegovy', 'Mounjaro', 'Truvada', 'Descovy', 'Ervebo', 'Calpol', 'Panadol', 'Nurofen', 'Tylenol', 'Advil', 'Viagra', 'Ventolin',
];

// Insulin is also the body's own hormone, so it only counts where it is something you take.
const MEDICINE = new RegExp(
  [
    `\\b(?:${MEDICINE_NAMES.join('|')})\\b`,
    `\\b[a-z-]*(?:${MEDICINE_STEMS.join('|')})s?\\b`,
    '\\b(?:cef|ceph)[a-z]{3,}(?:in|me|ne|ole|il|ren)\\b|\\bsulf[a-z]+(?:ine|ide)\\b',
    '\\b(?:tak\\w+|inject\\w*|using|prescribed|given|basal|human) insulin\\b|\\binsulin (?:injections?|pumps?|pens?|therapy|treatment|doses?|glargine|lispro|aspart|degludec|detemir)\\b',
    '\\b\\d[\\d.,]* ?(?:mg|mcg|µg|micrograms?|milligrams?)\\b(?! ?\\/ ?d?l\\b)',
  ].join('|'),
  'i'
);

export const namesMedicine = (text: string) => MEDICINE.test(text);

const PHONE_NUMBER = /(?<![\d,.])\b(?:999|911|988|NHS 111|111 (?:online|will)|116 ?123)\b|\bcall (?:111|112)\b|(?:\+|\b)(?:1-)?\(?\d{3}\)?-(?:\d{3}|[A-Z]{3})-(?:\d{4}|[A-Z]{4})\b|\b0\d{3} ?\d{3} ?\d{3,4}\b|\b0\d{4} ?\d{6}\b/;

/** Says what to do without another country's number, so the warning signs listed under it are kept. */
const withoutForeignNumbers = (text: string) =>
  text
    .replace(/\b(call(?:ing)?|dial|ring|phone|speak to at) (?:999|911|112)\b(?: or (?:999|911|112)\b)?/gi, '$1 your local emergency number')
    .replace(/\bget help from NHS 111\b/g, 'get urgent medical help')
    .replace(/\b(?:Get help from NHS|Call(?: NHS)?) 111\b/g, 'Get urgent medical help')
    .replace(/, call 111\b/g, ', get urgent medical help');

/**
 * The text without any sentence that names a medicine or a phone number of the publisher's own country.
 * "Auto-injector" stays, without the medicine in it, because it is what to reach for in an emergency.
 */
export function patientText(text: string): string {
  return text
    .split('\n')
    .filter(line => !/\b111 (?:online|will)\b/.test(line))
    .map(line =>
      withoutForeignNumbers(line)
        .replace(/\badrenaline (auto-?injector)/gi, '$1')
        .replace(/ \(such as an EpiPen\)/g, '')
        .split(/(?<=[^A-Z][.!?]) +(?=[^a-z])/)
        .filter(sentence => !namesMedicine(sentence) && !PHONE_NUMBER.test(sentence))
        .join(' ')
    )
    .filter(Boolean)
    .join('\n');
}
