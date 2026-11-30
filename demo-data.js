// Sirf demo ke sample questions. Firebase jodne ke baad ye use nahi hote.
export function demo() {
  const q = (id, subject, chapter, text, options, answer, explanation, year = null) =>
    [id, { id, subject, chapter, q: text, options, answer, explanation, year }];
  const cell = 'Cell Cycle and Cell Division', living = 'The Living World';
  const questions = Object.fromEntries([
    q('b1', 'Biology', cell, 'How many chromosomes does a normal human gamete have?', ['46', '23', '92', '22'], 1, 'Gametes are haploid (n = 23).'),
    q('b2', 'Biology', cell, 'Which phase has DNA replication?', ['G1 phase', 'S phase', 'G2 phase', 'M phase'], 1, 'DNA is synthesised in the S phase.'),
    q('b3', 'Biology', cell, 'Crossing over occurs in which stage of prophase I?', ['Leptotene', 'Zygotene', 'Pachytene', 'Diplotene'], 2, 'Crossing over takes place in pachytene.'),
    q('b4', 'Biology', cell, 'Chromosomes line up at the equator during:', ['Prophase', 'Metaphase', 'Anaphase', 'Telophase'], 1, 'They form the metaphase plate.'),
    q('b5', 'Biology', living, 'Who proposed binomial nomenclature as the standard system?', ['Darwin', 'Mendel', 'Linnaeus', 'Whittaker'], 2, 'Carolus Linnaeus.'),
    q('b6', 'Biology', living, 'Which is the correct way to write the scientific name of mango?', ['mangifera Indica', 'Mangifera indica', 'Mangifera Indica', 'mangifera indica'], 1, 'Genus starts with a capital, species with a small letter.'),
    q('p1', 'Physics', 'Units and Measurements', 'The SI unit of force is:', ['Joule', 'Newton', 'Watt', 'Pascal'], 1, 'Force is measured in newton.'),
    q('p2', 'Physics', 'Units and Measurements', 'Dimensional formula of velocity is:', ['[LT⁻¹]', '[LT⁻²]', '[MLT⁻¹]', '[L²T⁻¹]'], 0, 'Velocity = length / time.'),
    q('c1', 'Chemistry', 'Some Basic Concepts of Chemistry', 'Number of molecules in one mole of water is about:', ['6.022 × 10²³', '3.011 × 10²³', '18', '1.66 × 10⁻²⁴'], 0, 'One mole has Avogadro number of particles.')
  ]);
  const ids = Object.keys(questions);
  return {
    questions,
    tests: { t1: { id: 't1', name: 'Test 1', minutes: 9, questionIds: ids }, t2: { id: 't2', name: 'Test 2', minutes: 9, questionIds: [...ids].reverse() } },
    notes: {
      n1: { id: 'n1', subject: 'Biology', chapter: cell, title: 'Phases of the cell cycle', body: '# Interphase\n- **G1**: cell grows\n- **S**: DNA replicates\n- **G2**: preparation for division\n# M Phase\n- Prophase, Metaphase, Anaphase, Telophase' },
      n2: { id: 'n2', subject: 'Biology', chapter: living, title: 'Binomial nomenclature', body: '- Given by **Carolus Linnaeus**\n- First word: genus (capital letter)\n- Second word: specific epithet (small letter)' }
    },
    tricks: { k1: { id: 'k1', subject: 'Biology', chapter: cell, title: 'Prophase I order', body: 'Leptotene, Zygotene, Pachytene, Diplotene, Diakinesis: "Lazy Zebras Prefer Dull Days"' } },
    since: {}
  };
}
