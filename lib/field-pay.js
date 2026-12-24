/** Adds what the /fields/ page and the budget need to data/fields.yaml: shares, the usual contract and its pay. */
const SIZES = ['p50', 'p65', 'p75', 'full'];

export function toFieldPay(data, { germany }) {
  const { fields, steps, ...rest } = data.germany;
  return {
    germany: {
      ...rest,
      fields: fields.map((f) => {
        const share = Object.fromEntries(SIZES.map((s) => [s, Math.round((f[s] / f.positions) * 100)]));
        const usual = SIZES.reduce((a, b) => (f[b] > f[a] ? b : a));
        const step = germany.payScale.findIndex((s) => s.label === steps[usual]);
        if (step < 0) throw new Error(`fields.yaml: Germany has no pay step "${steps[usual]}"`);
        if (SIZES.reduce((sum, s) => sum + f[s], 0) > f.positions) throw new Error(`fields.yaml: ${f.id} adds up to more than its total`);
        return { id: f.id, name: f.name, positions: f.positions, guideline: f.guideline, share, usual, step, netMonthly: germany.payScale[step].netMonthly };
      }),
    },
    eth: data.eth,
  };
}
