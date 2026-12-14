'use strict';
// The `field: value` lines the commands read on stdin. Errors name the line, never its content.
function parseFields(input, keys, repeatable = []) {
  const fields = {};
  input.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const found = /^(\w+):(.*)$/.exec(line);
    if (!found || !keys.includes(found[1])) throw new Error(`line ${i + 1} is not "field: value"`);
    const [, key, value] = found;
    if (repeatable.includes(key)) (fields[key] ||= []).push(value.trim());
    else if (key in fields) throw new Error(`${key} is given twice`);
    else fields[key] = value.trim();
  });
  return fields;
}

module.exports = { parseFields };
