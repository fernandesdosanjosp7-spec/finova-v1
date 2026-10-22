import assert from 'node:assert/strict';
import { parseMoney, calculateTotals, parseCSV, entriesToCSV, prepareCSVImport } from '../dist/finance.js';

assert.equal(parseMoney('1.234,56'), 1234.56);
assert.equal(parseMoney('10,50'), 10.5);
assert.ok(Number.isNaN(parseMoney('-1')));
assert.ok(Number.isNaN(parseMoney('1e3')));
const rows = [
  { id: '1', date: '2026-10-01', description: 'Salário', amount: 4200, type: 'income', group: 'income', category: 'Salário líquido' },
  { id: '2', date: '2026-10-02', description: 'Compras; com "aspas"', amount: 0.1, type: 'expense', group: 'essential', category: 'Supermercado' },
  { id: '3', date: '2026-10-03', description: 'Luz', amount: 0.2, type: 'expense', group: 'essential', category: 'Luz' }
];
const totals = calculateTotals(rows);
assert.equal(totals.expenses, 0.3);
assert.equal(totals.balance, 4199.7);
assert.equal(totals.reserve, 1.8);
const roundtrip = parseCSV(entriesToCSV(rows));
assert.equal(roundtrip.entries.length, 3);
assert.equal(roundtrip.rejected, 0);
assert.equal(roundtrip.entries[1].description, rows[1].description);
assert.equal(roundtrip.entries[1].group, 'essential');
assert.equal(roundtrip.entries[0].amount, 4200);
assert.equal(parseCSV('Data;Descrição;Categoria;Tipo;Valor\n31/02/2026;Inválida;Luz;Despesa;10,00').rejected, 1);
assert.equal(parseCSV('Data;Descrição;Categoria;Tipo;Valor\n29/02/2024;Válida;Luz;Despesa;10,00').entries.length, 1);
assert.throws(() => parseCSV('Outro;Arquivo\n1;2'));
assert.throws(() => parseCSV('Data;Descrição;Categoria;Tipo;Valor\n"2026-10-01;Sem fim;Luz;Despesa;10,00'));
assert.ok(entriesToCSV([{ ...rows[0], description: '=HYPERLINK("https://example.com")' }]).includes("'=HYPERLINK"));
const repeatedCSV = parseCSV(entriesToCSV([rows[0], rows[0], rows[1], rows[1], rows[2]]));
const freshImport = prepareCSVImport(repeatedCSV.entries);
assert.equal(freshImport.candidates.length, 3);
assert.equal(freshImport.duplicateCount, 2);
const existingImport = prepareCSVImport(repeatedCSV.entries, [rows[0]]);
assert.equal(existingImport.candidates.length, 2);
assert.equal(existingImport.duplicateCount, 3);
const repeatedImport = prepareCSVImport(repeatedCSV.entries, rows);
assert.equal(repeatedImport.candidates.length, 0);
assert.equal(repeatedImport.duplicateCount, 5);
const distinctImport = prepareCSVImport([{ ...rows[0], amount: 500 }, { ...rows[0], date: '2026-10-05' }], rows);
assert.equal(distinctImport.candidates.length, 2);
console.log('PASS: Brazilian currency, integer-cent totals, reserve, CSV roundtrip and escaping, real date validation, invalid schema, formula protection, and deduplication within a CSV and against existing entries.');
