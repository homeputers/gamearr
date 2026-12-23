// @ts-nocheck
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { parseRomFilename } from './romFilename.js';

test('parseRomFilename extracts region and revision', () => {
  const parsed = parseRomFilename('Super Mario Bros. (USA) (Rev 1).nes');
  assert.equal(parsed.title, 'Super Mario Bros.');
  assert.equal(parsed.region, 'USA');
  assert.equal(parsed.revision, 'Rev 1');
});

test('parseRomFilename handles bracketed No-Intro flags', () => {
  const parsed = parseRomFilename('Contra (USA) [!].nes');
  assert.equal(parsed.title, 'Contra');
  assert.equal(parsed.region, 'USA');
  assert.deepEqual(parsed.flags, ['!']);
});

test('parseRomFilename normalizes underscores and whitespace', () => {
  const parsed = parseRomFilename('The_Legend_of_Zelda (Europe).sfc');
  assert.equal(parsed.title, 'The Legend of Zelda');
  assert.equal(parsed.region, 'Europe');
});

test('parseRomFilename returns only title when no descriptors present', () => {
  const parsed = parseRomFilename('Sonic the Hedgehog 2.md');
  assert.equal(parsed.title, 'Sonic the Hedgehog 2');
  assert.equal(parsed.region, undefined);
});

test('parseRomFilename detects combined regions', () => {
  const parsed = parseRomFilename('Game (USA, Europe).gba');
  assert.equal(parsed.region, 'USA, Europe');
});