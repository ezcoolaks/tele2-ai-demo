const fs = require('fs');
const path = require('path');

const tokenFilePath = path.join(__dirname, 'Light.tokens.json');
const rawData = fs.readFileSync(tokenFilePath, 'utf-8');
const tokens = JSON.parse(rawData);

function cleanValue(val) {
  if (typeof val === 'string') {
    return val.replace(/↘︎/g, '').replace(/\s+/g, '').replace(/^{/, '').replace(/}$/, '');
  }
  return val;
}

function cleanKeyName(key) {
  return key.replace(/↘︎/g, '').trim().replace(/\s+/g, '-');
}

function resolveAlias(val) {
  if (typeof val === 'string' && (val.includes('↘︎') || val.includes('{'))) {
    const cleanPath = cleanValue(val);
    const pathKeys = cleanPath.split('.');
    
    let current = tokens;
    for (const key of pathKeys) {
      if (current && current[key]) {
        current = current[key];
      } else {
        return val; 
      }
    }
    if (current && current.$value !== undefined) {
       return extractValue(current);
    }
    return current;
  }
  return val;
}

function extractValue(node) {
  if (node && node.$value !== undefined) {
    let val = node.$value;
    if (typeof val === 'object' && val !== null && val.hex) {
      return val.hex;
    }
    if (typeof val === 'string') {
       return resolveAlias(val);
    }
    return val;
  }
  return null;
}

function buildNestedObject(node) {
  const result = {};
  if (!node || typeof node !== 'object') return result;

  for (const [rawKey, value] of Object.entries(node)) {
    if (rawKey === '$extensions' || rawKey === '$type') continue;
    
    const cleanKey = cleanKeyName(rawKey);
    
    if (value && value.$value !== undefined) {
      const extracted = extractValue(value);
      if (extracted !== null) {
         result[cleanKey] = extracted;
      }
    } else if (typeof value === 'object' && value !== null) {
      const nested = buildNestedObject(value);
      if (Object.keys(nested).length > 0) {
        result[cleanKey] = nested;
      }
    }
  }
  return result;
}

// --- MAIN EXECUTION FOR TAILWIND V4 ---
console.log('🔄 Parsing Light.tokens.json for Tailwind v4...');

try {
  const tailwindColors = buildNestedObject(tokens.color || {});
  
  // Flatten the nested object into CSS variables (e.g., --color-base-surface-primary)
  function flattenToCSSVariables(obj, prefix = '') {
    let css = '';
    for (const [key, value] of Object.entries(obj)) {
      const currentKey = prefix ? `${prefix}-${key}` : key;
      if (typeof value === 'object' && value !== null) {
        css += flattenToCSSVariables(value, currentKey);
      } else if (typeof value === 'string') {
        css += `  --color-${currentKey}: ${value};\n`;
      }
    }
    return css;
  }

  const cssVariables = flattenToCSSVariables(tailwindColors);

  // Generate the final globals.css structure
  const cssOutput = `
@import "tailwindcss";

@theme {
${cssVariables}
}
  `;

  // Write directly to the Next.js global CSS file
  const outputPath = path.join(__dirname, 'src', 'app', 'globals.css');
  fs.writeFileSync(outputPath, cssOutput.trim());
  
  console.log('✅ Success! src/app/globals.css has been rewritten with the Tele2 @theme.');

} catch (error) {
  console.error("❌ Failed to parse tokens:", error);
}