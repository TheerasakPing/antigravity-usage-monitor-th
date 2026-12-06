import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS_SCHEMA, createDefaultSettingsObject, normalizeFullSettings } from '../backend/settings/schema.mjs';
import { LOGIN_CALLBACK_COPY } from '../backend/accounts/login.mjs';
import { CLI_STATUS_COPY } from '../backend/cli/terminal.mjs';
import { formatCliStatusLineCapsule } from '../backend/cli/render.mjs';
import { STANDALONE_LOCALE_COPY, resolveStandaloneRequestLocale, localizeStandaloneIndexHtml } from '../backend/runtime/standalone-server.mjs';
import { LOCALE_DEFAULT_CURRENCY, resolveEffectiveCurrency } from '../shared/currency-catalog.mjs';
import { normalizeLanguageSetting, resolveLocaleFromLanguageTag } from '../shared/settings-normalization.mjs';
import { I18N_DICTIONARIES, getEffectiveLocale, setI18nLanguage, t } from '../src/i18n/index.js';
import { I18N_MESSAGES_EN_US } from '../src/i18n/en-US.js';
import { THAI_TRANSLATED_KEY_COUNT, THAI_UNTRANSLATED_KEYS } from '../src/i18n/th-TH.js';
import { formatDateSpanBadge } from '../src/core/formatters.js';

test('Thai is the fresh-install default while explicit saved language preferences remain intact', () => {
  assert.equal(DEFAULT_SETTINGS_SCHEMA.language, 'th-TH');
  assert.equal(createDefaultSettingsObject().language, 'th-TH');
  assert.equal(normalizeFullSettings({}).language, 'th-TH');
  assert.equal(normalizeFullSettings({ language: 'en-US' }).language, 'en-US');
  assert.equal(normalizeFullSettings({ language: 'auto' }).language, 'auto');
});

test('Thai locale aliases, panel dictionary parity, and default runtime locale are registered', () => {
  assert.equal(resolveLocaleFromLanguageTag('th'), 'th-TH');
  assert.equal(resolveLocaleFromLanguageTag('th_TH'), 'th-TH');
  assert.equal(normalizeLanguageSetting('th'), 'th-TH');
  assert.equal(resolveLocaleFromLanguageTag('unknown-locale'), 'th-TH');
  assert.deepEqual(Object.keys(I18N_DICTIONARIES['th-TH']).sort(), Object.keys(I18N_MESSAGES_EN_US).sort());
  assert.equal(getEffectiveLocale(), 'th-TH');
  assert.equal(t('nav.overview'), 'ภาพรวมสด');
  assert.equal(THAI_TRANSLATED_KEY_COUNT, Object.keys(I18N_MESSAGES_EN_US).length);
  assert.deepEqual(THAI_UNTRANSLATED_KEYS, []);
});

test('Thai locale is available in login callback, standalone login, CLI status, and THB currency', () => {
  assert.equal(LOGIN_CALLBACK_COPY['th-TH'].htmlLang, 'th-TH');
  assert.equal(STANDALONE_LOCALE_COPY['th-TH'].htmlLang, 'th-TH');
  assert.equal(resolveStandaloneRequestLocale({ headers: {} }), 'th-TH');
  assert.equal(resolveStandaloneRequestLocale({ headers: { 'accept-language': 'th-TH,th;q=0.9,en;q=0.8' } }, 'auto'), 'th-TH');
  assert.match(localizeStandaloneIndexHtml('<html lang="zh-CN"><title>用量监控</title>', 'th-TH'), /lang="th-TH"/);
  assert.equal(CLI_STATUS_COPY['th-TH'].idle, 'ว่าง');
  assert.match(formatCliStatusLineCapsule({ hasTelemetry: false }, { color: false, slots: ['context'] }), /บริบท/);
  assert.equal(LOCALE_DEFAULT_CURRENCY['th-TH'], 'THB');
  assert.equal(resolveEffectiveCurrency('auto', 'th-TH'), 'THB');
});

test('Thai date labels use Buddhist Era formatting', () => {
  const start = new Date('2026-01-15T00:00:00.000Z').getTime();
  const end = new Date('2027-01-15T00:00:00.000Z').getTime();
  const label = formatDateSpanBadge(start, end, { locale: 'th-TH' });
  assert.match(label, /2569/);
  assert.match(label, /ม\.ค\.|มกราคม/);
});

test('switching locale still supports English and can return to Thai', () => {
  assert.equal(setI18nLanguage('en-US'), 'en-US');
  assert.equal(t('nav.overview'), 'Live');
  assert.equal(setI18nLanguage('th-TH'), 'th-TH');
  assert.equal(t('nav.overview'), 'ภาพรวมสด');
});
