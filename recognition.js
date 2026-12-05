export const RECOGNITION_DEFAULTS = [
  { role: 'author', enabled: true, wrapper: '[]' },
  { role: 'series', enabled: true, wrapper: '『』' },
  { role: 'name', enabled: true, wrapper: 'none' },
  { role: 'variant', enabled: true, wrapper: '【】' },
  { role: 'mode', enabled: true, wrapper: '（）' },
  { role: 'style', enabled: true, wrapper: '「」' },
  { role: 'note', enabled: false, wrapper: '()' },
];
export const DEFAULT_MODE_MAPPINGS = [
  {role:'mode',word:'日夜自动',enabled:true,builtinMode:true,aliases:['日夜自动','自动日夜','日夜自适应','自适应日夜','自动适配日夜','日夜自动适配','日夜自适配','日夜自动切换','日夜自适应切换','自动切换日夜','日夜切换','日夜随系统','随系统日夜','日夜','日/夜','日-夜','auto','automatic']},
  {role:'mode',word:'日间',enabled:true,builtinMode:true,aliases:['日间','白天','亮色','浅色','白昼','light','day','日','昼','亮','浅']},
  {role:'mode',word:'夜间',enabled:true,builtinMode:true,aliases:['夜间','夜晚','暗色','深色','黑夜','night','dark','夜','晚','暗','深']},
];
export const DEFAULT_DEVICE_MAPPINGS = [
  {role:'device',word:'PC端',enabled:true,builtinDevice:true,deviceValue:'desktop',aliases:['PC端','电脑端','桌面端','desktop','PC','电脑','桌面']},
  {role:'device',word:'移动端',enabled:true,builtinDevice:true,deviceValue:'mobile',aliases:['移动端','手机端','PE端','mobile','phone','移动','手机','PE']},
];
export const RECOGNITION_LABELS = { author: '作者名', series: '系列名', name: '美化名', variant: '颜色/款式名', mode: '日/夜', device: 'PC/移动', style: '风格标签', note: '备注' };
export const RECOGNITION_WRAPPERS = { '[]': '[ ] 方括号', '【】': '【 】方括号', '（）': '（ ）圆括号', '()': '( ) 圆括号', '「」': '「 」括号', '『』': '『 』括号', '-': '- 横杠', '/': '/ 斜杠', '_': '_ 下划线', '·': '· 圆点', space: '空格', custom: '自定义' };
const separatorOf = b => b.wrapper === 'custom' ? (b.customSeparator || '').trim() : b.wrapper === 'space' ? ' ' : b.wrapper;
const brackets = new Set(['[]', '【】', '（）', '()', '「」', '『』']);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function normalizeBlocks(blocks) {
  if (!Array.isArray(blocks)) return RECOGNITION_DEFAULTS.map(x => ({ ...x }));
  const roles = blocks.map(x => x?.role);
  if (blocks.length === 4 && new Set(roles).size === 4 && ['author', 'name', 'variant', 'mode'].every(role => roles.includes(role))) {
    blocks = [...blocks, RECOGNITION_DEFAULTS.find(b => b.role === 'style')];
  }
  const updatedRoles = blocks.map(x => x?.role);
  if (blocks.length === 5 && new Set(updatedRoles).size === 5 && ['author', 'name', 'variant', 'mode', 'style'].every(role => updatedRoles.includes(role))) {
    blocks = [...blocks];
    blocks.splice(blocks.findIndex(b => b.role === 'name'), 0, RECOGNITION_DEFAULTS.find(b => b.role === 'series'));
  }
  const priorRoles = blocks.map(x => x?.role);
  if (blocks.length === 6 && new Set(priorRoles).size === 6 && ['author', 'series', 'name', 'variant', 'mode', 'style'].every(role => priorRoles.includes(role))) {
    blocks = [...blocks, RECOGNITION_DEFAULTS.find(b => b.role === 'note')];
  }
  if (blocks.length !== RECOGNITION_DEFAULTS.length || new Set(blocks.map(x => x?.role)).size !== RECOGNITION_DEFAULTS.length || !RECOGNITION_DEFAULTS.every(d => blocks.some(x => x?.role === d.role))) return RECOGNITION_DEFAULTS.map(x => ({ ...x }));
  return blocks.map(b => ({ role: b.role, enabled: b.role === 'name' || b.enabled !== false, wrapper: b.role === 'name' ? 'none' : (Object.hasOwn(RECOGNITION_WRAPPERS, b.wrapper) ? b.wrapper : RECOGNITION_DEFAULTS.find(d => d.role === b.role).wrapper), customSeparator: typeof b.customSeparator === 'string' ? b.customSeparator.slice(0, 12) : '' }));
}
export function recognitionFormula(blocks) {
  const active = normalizeBlocks(blocks).filter(b => b.enabled);
  const anchor = active.findIndex(b => b.role === 'name');
  return active.map((b, i) => {
    const label = RECOGNITION_LABELS[b.role];
    if (b.role === 'name') return label;
    if (brackets.has(b.wrapper)) return b.wrapper[0] + label + b.wrapper[1];
    const sep = b.wrapper === 'custom' ? (separatorOf(b) || '〈分隔符〉') : separatorOf(b);
    return i < anchor ? label + sep : sep + label;
  }).join('');
}
// One editable expression, with each surrounding field optional.
export function recognitionRegexSource(blocks) {
  const all = normalizeBlocks(blocks).filter(b => b.enabled);
  const delimiters = [...new Set(all.filter(b => b.role !== 'name').flatMap(b => brackets.has(b.wrapper) ? [...b.wrapper] : [separatorOf(b)]).filter(Boolean))];
  const excluded = delimiters.map(delimiter => delimiter === ' ' ? '\\s' : esc(delimiter)).join('|');
  const token = excluded ? `(?:(?!(?:${excluded}))[\\s\\S])+?` : '.+?';
  const anchor = all.findIndex(b => b.role === 'name');
  let source = '^\\s*';
  all.forEach((b, i) => {
    if (b.role === 'name') { source += `(?<name>${token})`; return; }
    const group = `(?<${b.role}>${token})`;
    if (brackets.has(b.wrapper)) source += `(?:${esc(b.wrapper[0])}${group}${esc(b.wrapper[1])})?`;
    else {
      const sep = b.wrapper === 'space' ? '\\s+' : `\\s*${esc(separatorOf(b))}\\s*`;
      source += `(?:${i < anchor ? group + sep : sep + group})?`;
    }
  });
  return source + '\\s*$';
}

// Enumerate optional fields and refuse a filename when more than one interpretation fits.
export function recognitionPatterns(blocks) {
  const all = normalizeBlocks(blocks).filter(b => b.enabled);
  const optional = all.filter(b => b.role !== 'name');
  const delimiters = [...new Set(all.filter(b => b.role !== 'name').flatMap(b => brackets.has(b.wrapper) ? [...b.wrapper] : [separatorOf(b)]).filter(Boolean))];
  const excluded = delimiters.map(delimiter => delimiter === ' ' ? '\\s' : esc(delimiter)).join('|');
  const token = excluded ? `(?:(?!(?:${excluded}))[\\s\\S])+?` : '.+?';
  const patterns = [];
  for (let mask = 0; mask < 2 ** optional.length; mask++) {
    const chosen = all.filter(b => b.role === 'name' || (mask & (1 << optional.indexOf(b))));
    const anchor = chosen.findIndex(b => b.role === 'name');
    let source = '^\\s*';
    chosen.forEach((b, i) => {
      if (b.role === 'name') { source += `(?<name>${token})`; return; }
      const group = `(?<${b.role}>${token})`;
      if (brackets.has(b.wrapper)) source += `${esc(b.wrapper[0])}${group}${esc(b.wrapper[1])}`;
      else {
        const sep = b.wrapper === 'space' ? '\\s+' : `\\s*${esc(separatorOf(b))}\\s*`;
        source += i < anchor ? group + sep : sep + group;
      }
    });
    source += '\\s*$';
    patterns.push(new RegExp(source, 'u'));
  }
  return patterns;
}
export function parseRecognition(filename, blocks, colorMap, autoColor = true, customRegex = '') {
  const input = String(filename || '').replace(/\.json$/i, '').trim();
  if (!input) return { error: '请输入文件名' };
  if (!customRegex && normalizeBlocks(blocks).some(b => b.enabled && b.wrapper === 'custom' && !separatorOf(b))) return { error: '请填写自定义分隔符' };
  let expression;
  try {
    const source = customRegex || recognitionRegexSource(blocks);
    expression = new RegExp(source, 'u');
    if (!source.includes('(?<name>')) return { error: '正则须包含命名分组 (?<name>...)' };
  } catch { return { error: '正则表达式无效' }; }
  const mainMatch = expression.exec(input);
  if (!mainMatch?.groups?.name?.trim()) return { error: '文件名不符合规则' };
  const results = [];
  const patterns = customRegex ? [expression] : recognitionPatterns(blocks);
  for (const regex of patterns) {
    const match = regex.exec(input);
    if (!match) continue;
    const groups = Object.fromEntries(Object.entries(match.groups || {}).filter(([, value]) => value !== undefined).map(([key, value]) => [key, value.trim()]));
    if (Object.values(groups).some(x => !x)) continue;
    const mode = (groups.mode || '').toLowerCase().replace(/(模式|主题|版)$/u, '').trim();
    const day = ['日', '日间', '白天', '昼', '亮', '亮色', '浅', '浅色', '白昼', 'day', 'light'];
    const night = ['夜', '夜间', '夜晚', '晚', '暗', '暗色', '深', '深色', '黑夜', 'night', 'dark'];
    const auto = ['日夜自动', '自动日夜', '日夜自适应', '自适应日夜', '自动适配日夜', '日夜自动适配', '日夜自适配', '日夜自动切换', '日夜自适应切换', '自动切换日夜', '日夜切换', '日夜随系统', '随系统日夜', '日夜', '日/夜', '日-夜', 'auto', 'automatic'];
    if (mode && !day.includes(mode) && !night.includes(mode) && !auto.includes(mode)) continue;
    const variant = groups.variant || '';
    const colorKey = variant.toLowerCase().replace(/(?:配色|色|版|系|款|主题)$/u, '').trim();
    const hex = autoColor && Object.hasOwn(colorMap, colorKey) ? colorMap[colorKey] : '';
    const styles = [...new Set((groups.style || '').split(/[,，、;；]+/u).map(tag => tag.trim()).filter(Boolean))];
    results.push({ name: groups.name, author: groups.author || '', series: groups.series || '', label: hex ? '' : variant, color: hex ? colorKey : '', colorHex: hex, mode: auto.includes(mode) ? 'auto' : day.includes(mode) ? 'day' : night.includes(mode) ? 'night' : '', styles, note: groups.note || '' });
  }
  const unique = [...new Map(results.map(x => [JSON.stringify(x), x])).values()];
  return unique.length === 1 ? unique[0] : { error: unique.length ? '存在多种解析结果，请调整规则' : '文件名不符合规则' };
}


function removeCapturedWords(text, words) {
  for (const word of words) {
    let at = text.indexOf(word);
    while (at !== -1) {
      const left = text.slice(0, at);
      let right = text.slice(at + word.length);
      const separator = left.match(/[@:_\-·/]+$/u)?.[0];
      if (separator && right.startsWith(separator)) right = right.slice(separator.length);
      text = left + right;
      at = text.indexOf(word, at);
    }
  }
  return text.replace(/\[\s*\]|【\s*】|\(\s*\)|（\s*）|「\s*」|『\s*』/gu, '').replace(/^[\s@:_\-·/]+|[\s@:_\-·/]+$/gu, '').trim();
}

// Rules parse independently. Never combine two competing interpretations.
export function normalizeRecognitionRules(config, migrateWords = true) {
  if (!Array.isArray(config.rules)) {
    config.rules = [{ id: 'legacy', name: '原有命名规则', enabled: true, kind: config.customRegex ? 'regex' : 'format', blocks: normalizeBlocks(config.blocks), customRegex: config.customRegex || '' }];
  }
  config.rules = config.rules.filter(rule => rule && typeof rule === 'object').map((rule, index) => Object.assign(rule, {
    id: String(rule.id || `rule_${index}`), name: String(rule.name || '未命名规则'),
    enabled: rule.enabled !== false, kind: ['format', 'regex', 'words'].includes(rule.kind) ? rule.kind : 'format',
    blocks: normalizeBlocks(rule.blocks), mappings: Array.isArray(rule.mappings) ? rule.mappings.filter(m => m && typeof m.word === 'string' && Object.hasOwn(RECOGNITION_LABELS, m.role) && m.role !== 'name') : [],
  }));
  if (migrateWords) {
    if (config.wordMappingVersion !== 1) {
      const mappings = Array.isArray(config.wordMappings) ? [...config.wordMappings] : [];
      config.previousWordRules = config.rules.filter(rule => rule.mappings.length).map(rule => JSON.parse(JSON.stringify(rule)));
      for (const rule of config.rules) for (const mapping of rule.mappings) {
        if (!mappings.some(m => m.word === mapping.word && m.role === mapping.role)) mappings.push({ ...mapping, enabled: rule.enabled && rule.kind !== 'regex' && mapping.enabled !== false });
      }
      config.wordMappings = mappings;
      config.rules = config.rules.filter(rule => rule.kind !== 'words');
      config.wordMappingVersion = 1;
    }
    config.wordMappings = (Array.isArray(config.wordMappings) ? config.wordMappings : []).filter(m => m && typeof m.word === 'string' && Object.hasOwn(RECOGNITION_LABELS, m.role) && m.role !== 'name');
    if (config.dayNightMappingVersion !== 1) {
      config.previousModeBlocks = config.rules.map(rule => ({id:rule.id,blocks:JSON.parse(JSON.stringify(rule.blocks))}));
      if (!config.wordMappings.some(m => m.role === 'mode' && m.word.trim())) config.wordMappings.push(...DEFAULT_MODE_MAPPINGS.map(m => ({...m,aliases:[...m.aliases]})));
      config.dayNightMappingVersion = 1;
    }
    if (!config.wordFieldEnabled || typeof config.wordFieldEnabled !== 'object' || Array.isArray(config.wordFieldEnabled)) config.wordFieldEnabled = {};
    if (config.wordMappingEnabled === false) for (const mapping of config.wordMappings) config.wordFieldEnabled[mapping.role] = false;
    delete config.wordMappingEnabled;
    if (config.fixedDayNightVersion !== 2) {
      config.previousEditableModeMappings = config.wordMappings.filter(m => m.role === 'mode').map(m => JSON.parse(JSON.stringify(m)));
      const previous = config.previousEditableModeMappings;
      if (previous.length && previous.every(m => m.enabled === false)) config.wordFieldEnabled.mode = false;
      config.wordMappings = [...config.wordMappings.filter(m => m.role !== 'mode'), ...DEFAULT_MODE_MAPPINGS.map(m => ({...m,aliases:[...m.aliases]}))];
      config.fixedDayNightVersion = 2;
    }
    if (config.fixedDeviceMappingVersion !== 1) {
      config.wordMappings = [...config.wordMappings.filter(m => m.role !== 'device'), ...DEFAULT_DEVICE_MAPPINGS.map(m => ({...m,aliases:[...m.aliases]}))];
      config.fixedDeviceMappingVersion = 1;
    }
    for (const rule of config.rules) rule.blocks = rule.blocks.map(b => b.role === 'mode' ? {...b,enabled:false} : b);

  }
  return config.rules;
}

function parseRecognitionRuleSet(filename, config, colorMap) {
  const rules = normalizeRecognitionRules(config, false).filter(r => r.enabled);
  let input = String(filename || '').replace(/\.json$/i, '').trim();
  if (!input) return { error: '请输入文件名' };
  const captured = {};
  const mappingNames = [];
  const claimed = [];
  for (const rule of rules.filter(r => r.kind === 'words')) {
    for (const mapping of rule.mappings) {
      const isBuiltin = Boolean(mapping.builtinMode || mapping.builtinDevice);
      const aliases = isBuiltin ? mapping.aliases : [mapping.word];
      for (const alias of aliases || []) {
        const word = alias.trim();
        if (!word) continue;
        const haystack = isBuiltin ? input.toLowerCase() : input;
        const needle = isBuiltin ? word.toLowerCase() : word;
        let at = haystack.indexOf(needle);
        while (at !== -1) {
          const end = at + word.length;
          const boundary = !isBuiltin || (!/[\p{L}\p{N}]/u.test(input.slice(0,at).slice(-1)) && !/[\p{L}\p{N}]/u.test(input.slice(end,end+1)));
          if (boundary) {
            const actualWord = input.slice(at,end);
            const overlap = claimed.find(c => at < c.end && end > c.at);
            if (overlap && isBuiltin && overlap.role === mapping.role && overlap.at <= at && overlap.end >= end) {
              at = haystack.indexOf(needle,end);
              continue;
            }
            if (overlap && (overlap.role !== mapping.role || overlap.word !== actualWord)) return { error:'词语捕获存在重叠或字段冲突',matchedRules:[overlap.rule,rule.name] };
            if (!overlap) claimed.push({at,end,role:mapping.role,word:actualWord,rule:rule.name});
            (captured[mapping.role] ||= new Set()).add(mapping.builtinDevice ? mapping.deviceValue : mapping.builtinMode ? mapping.word : word);
            mappingNames.push(rule.name);
          }
          at = haystack.indexOf(needle,end);
        }
      }
    }
  }
  // Keep separators intact: a word can be the content of a bracketed/ordered field.
  // Try the original first, then a cleaned name for independent word-only suffixes.
  const capturedWords = [...new Set(claimed.map(c => c.word))];
  const cleaned = removeCapturedWords(input, capturedWords);
  const matches = [];
  const failures = [];
  for (const rule of rules.filter(r => r.kind !== 'words')) {
    const parse = text => parseRecognition(text, rule.blocks, colorMap, config.autoMapStandardColors !== false, rule.customRegex || '');
    let result = parse(input);
    if (result.error && claimed.length && cleaned) result = parse(cleaned);
    if (result.error) { if (result.error !== '文件名不符合规则') failures.push(`${rule.name}：${result.error}`); continue; }
    // A generic name capture must not consume the literal metadata just mapped.
    if (claimed.length && result.name === input && cleaned) result = parse(cleaned);
    if (!result.error) {
      result.name = removeCapturedWords(result.name, capturedWords);
      if (result.name) matches.push({ rule: rule.name, result });
    }
  }
  if (!matches.length && claimed.length && cleaned && !rules.some(r => r.kind !== 'words')) {
    matches.push({ rule: '词语捕获', result: parseRecognition(cleaned, normalizeBlocks().map(b => ({ ...b, enabled: b.role === 'name' })), colorMap) });
  }
  if (!matches.length) return { error: failures.join('；') || '没有匹配的规则' };
  if (failures.length) return { error: failures.join('；'), matchedRules: matches.map(m => m.rule) };
  for (const match of matches) {
    match.result.device = match.result.device || '';
    for (const [role, values] of Object.entries(captured)) {
      const value = [...values];
      const key = role === 'style' ? 'styles' : role === 'variant' ? 'label' : role;
      if (role === 'style') match.result.styles = [...new Set([...match.result.styles, ...value])];
      else if (role === 'note') match.result.note = [...new Set([match.result.note, ...value].filter(Boolean))].join('\n');
      else {
        let target = value[0];
        if (value.length > 1) return { error: `${RECOGNITION_LABELS[role]}捕获到多个词语`, matchedRules: [...new Set(mappingNames)] };
        if (role === 'mode') {
          const parsed = parseRecognition(`x(${target})`, normalizeBlocks().map(b => ({ ...b, enabled: ['name', 'mode'].includes(b.role), wrapper: b.role === 'mode' ? '()' : b.wrapper })), colorMap);
          if (parsed.error) return { error: '日夜词语须使用日间、夜间等明确名称' };
          target = parsed.mode;
        }
        if (role === 'device') {
          if (!['desktop', 'mobile'].includes(target)) return { error: '双端词语须使用 PC 或移动等明确名称' };
        }
        if (role === 'variant') {
          const parsed = parseRecognition(`x【${target}】`, normalizeBlocks().map(b => ({ ...b, enabled: ['name', 'variant'].includes(b.role) })), colorMap, config.autoMapStandardColors !== false);
          if (parsed.error) return { error: '颜色/款式词语无法识别' };
          const existing = match.result.colorHex || match.result.label;
          const incoming = parsed.colorHex || parsed.label;
          if (existing && existing !== incoming) return { error: `词语捕获与「${match.rule}」的颜色/款式名冲突` };
          Object.assign(match.result, { label: parsed.label, color: parsed.color, colorHex: parsed.colorHex });
          continue;
        }
        const existing = match.result[key];
        if (existing && existing !== target) return { error: `词语捕获与「${match.rule}」的${RECOGNITION_LABELS[role]}冲突` };
        match.result[key] = target;
      }
    }
  }
  const unique = new Map(matches.map(m => [JSON.stringify(m.result), m.result]));
  const matchedRules = [...new Set([...matches.map(m => m.rule), ...mappingNames])];
  return unique.size === 1 ? { ...unique.values().next().value, matchedRules } : { error: '多条规则的识别结果不同，已跳过', matchedRules, conflicts: matches };
}

// Resolve complete naming formats before applying shared literal captures.
export function parseRecognitionRules(filename, config, colorMap) {
  const rules = normalizeRecognitionRules(config).filter(rule => rule.enabled);
  const matches = [];
  const failures = [];
  for (const rule of rules) {
    const active = { ...rule, customRegex: rule.kind === 'regex' ? rule.customRegex : '' };
    const result = parseRecognitionRuleSet(filename, { ...config, rules: [active] }, colorMap);
    if (result.error) {
      if (!['没有匹配的规则', '文件名不符合规则'].includes(result.error)) failures.push(`${rule.name}：${result.error}`);
      continue;
    }
    const { matchedRules, ...fields } = result;
    matches.push({ rule: rule.name, active, result: fields });
  }
  if (failures.length) return { error: failures.join('；') };
  if (!matches.length && rules.length) return { error: String(filename || '').trim() ? '没有匹配的规则' : '请输入文件名' };
  const distinct = new Map(matches.map(match => [JSON.stringify(match.result), match.result]));
  const matchedRules = [...new Set(matches.map(match => match.rule))];
  if (distinct.size > 1) return { error: '多条命名规则的识别结果不同，已跳过', matchedRules, conflicts: matches.map(({rule,result}) => ({rule,result})) };
  const mappings = config.wordMappings.filter(mapping => config.wordFieldEnabled[mapping.role] !== false && mapping.enabled !== false && mapping.word.trim());
  const naming = matches[0]?.active || { id:'name',name:'美化名',kind:'format',enabled:true,blocks:normalizeBlocks().map(b => ({...b,enabled:b.role === 'name'})) };
  const result = parseRecognitionRuleSet(filename, { ...config, rules: [naming, ...(mappings.length ? [{id:'global_words',name:'通用词语映射',kind:'words',enabled:true,mappings}] : [])] }, colorMap);
  if (result.error) return result;
  return { ...result, matchedRules: [...matchedRules, ...(mappings.length && result.matchedRules?.includes('通用词语映射') ? ['通用词语映射'] : [])] };
}
