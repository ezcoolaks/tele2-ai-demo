const fs = require('fs');
const path = require('path');
require('dotenv').config();

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

// 1. Extract our Tele2 Vocabulary
// We read the tailwind config we just generated to tell the AI exactly what colors exist.
function getTele2Vocabulary() {
  try {
    const configPath = path.join(__dirname, 'tailwind.config.js');
    const configContent = fs.readFileSync(configPath, 'utf-8');
    // Extract just the colors object to feed to the AI
    const colorsMatch = configContent.match(/colors:\s*({[\s\S]*?}),\n\s*plugins/);
    return colorsMatch ? colorsMatch[1] : "{}";
  } catch (e) {
    console.warn("Could not load tailwind.config.js. Run the token parser first.");
    return "{}";
  }
}

async function generateComponent(businessPrompt) {
  const tele2Colors = getTele2Vocabulary();

  const systemPrompt = `
    You are an expert Principal Frontend Engineer at Tele2. 
    Your job is to generate accessible (WCAG AA), production-ready React components using Tailwind CSS.
    
    CRITICAL BRAND RULES:
    1. You MUST NOT invent any colors. 
    2. You may ONLY use the custom Tailwind colors provided in this JSON object:
    ${tele2Colors}
    
    Format classes exactly like standard Tailwind, e.g., if the JSON has "surface-primary", use "bg-surface-primary" or "text-surface-primary".
    
    OUTPUT RULES:
    - Output ONLY the raw TypeScript React (.tsx) code.
    - Do not include markdown formatting (like \`\`\`tsx).
    - Do not explain your code. Just return the component.
    - Ensure it is a functional component ready to be dropped into a Next.js app.
  `;

  console.log(`🚀 Sending prompt to OpenRouter: "${businessPrompt}"...`);

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'HTTP-Referer': 'http://localhost:3000', // OpenRouter requires this
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'anthropic/claude-3.5-sonnet',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: businessPrompt }
        ],
        temperature: 0.2 // Low temperature for code consistency
      })
    });

    if (!response.ok) {
      throw new Error(`OpenRouter API Error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    let reactCode = data.choices[0].message.content.trim();
    
    // Clean up if the AI accidentally included markdown blocks
    reactCode = reactCode.replace(/^```(tsx|typescript|javascript|react)?\n/, '').replace(/\n```$/, '');

    // Save the file
    const componentName = businessPrompt.split(' ')[1] || 'GeneratedComponent'; // Naive naming
    const outputPath = path.join(__dirname, 'src', 'components', `${componentName}.tsx`);
    
    // Ensure directory exists
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, reactCode);
    
    console.log(`✅ Success! Component saved to: ${outputPath}`);

  } catch (error) {
    console.error("❌ Generation failed:", error);
  }
}

// Get the user prompt from the command line
const userPrompt = process.argv.slice(2).join(' ');

if (!userPrompt) {
  console.log('Please provide a prompt. Example: node generate-ui.js "Create a Hero banner for a Summer Sale"');
  process.exit(1);
}

generateComponent(userPrompt);