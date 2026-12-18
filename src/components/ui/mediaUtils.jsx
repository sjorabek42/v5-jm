import React from 'react';

/* ------------------------------------------------------------------ */
/* Kengaytma ro'yxatlari                                              */
/* ------------------------------------------------------------------ */

export const CODE_EXTENSIONS = new Set([
  'html', 'htm', 'xhtml', 'css', 'scss', 'sass', 'less', 'styl',
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'cts', 'tsx', 'vue', 'svelte', 'astro',
  'py', 'pyw', 'pyx', 'pyi', 'ipynb',
  'c', 'h', 'cpp', 'cc', 'cxx', 'hpp', 'hh', 'hxx', 'ino',
  'java', 'kt', 'kts', 'groovy', 'scala', 'clj', 'cljs',
  'go', 'rs', 'zig', 'nim', 'd', 'v', 'cr',
  'cs', 'fs', 'vb', 'fsx',
  'php', 'phtml', 'rb', 'erb', 'pl', 'pm', 'lua', 'r', 'jl', 'ex', 'exs', 'erl', 'hrl', 'hs', 'ml', 'ocaml',
  'swift', 'm', 'mm', 'dart', 'sol', 'move', 'cairo',
  'sh', 'bash', 'zsh', 'fish', 'ps1', 'psm1', 'bat', 'cmd', 'awk', 'sed',
  'dockerfile', 'makefile', 'cmake', 'ninja', 'gradle', 'tf', 'tfvars', 'hcl', 'nginx', 'apacheconf',
  'json', 'jsonc', 'json5', 'jsonl', 'ndjson',
  'xml', 'svg', 'plist', 'xsd', 'xsl', 'rss', 'atom',
  'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'properties', 'env', 'dotenv', 'editorconfig',
  'sql', 'psql', 'mysql', 'sqlite', 'graphql', 'gql', 'proto', 'prisma',
  'txt', 'md', 'markdown', 'mdx', 'rst', 'adoc', 'tex', 'latex', 'bib', 'org',
  'csv', 'tsv', 'log', 'diff', 'patch', 'gitignore', 'gitattributes', 'dockerignore', 'htaccess', 'robots',
]);

export const OFFICE_EXTENSIONS = new Set([
  'doc', 'docx', 'docm', 'dotx', 'xls', 'xlsx', 'xlsm', 'ods',
  'ppt', 'pptx', 'pptm', 'odp', 'odt', 'rtf',
]);

export const AUDIO_EXTENSIONS = new Set([
  'mp3', 'wav', 'ogg', 'oga', 'flac', 'aac', 'm4a', 'wma', 'opus', 'aiff', 'mid', 'midi', 'weba',
]);

export const VIDEO_EXTENSIONS = new Set([
  'mp4', 'webm', 'mov', 'mkv', 'avi', 'wmv', 'flv', 'm4v', '3gp', 'ogv',
]);

export const IMAGE_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico', 'svg', 'tiff', 'tif', 'heic', 'heif',
]);

export const ARCHIVE_EXTENSIONS = new Set(['zip', 'jar', 'apk', 'aar', 'xpi', 'whl']);

export const SPEED_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];

/* ------------------------------------------------------------------ */
/* Yordamchi funksiyalar                                              */
/* ------------------------------------------------------------------ */

export const getExt = (name = '') => {
  const lower = name.toLowerCase();
  const base = lower.split('/').pop() || lower;
  if (base === 'dockerfile') return 'dockerfile';
  if (base === 'makefile') return 'makefile';
  if (base.startsWith('.env')) return 'env';
  if (base === '.gitignore') return 'gitignore';
  const parts = base.split('.');
  return parts.length > 1 ? parts.pop() : '';
};

export const MIME_BY_EXT = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', pdf: 'application/pdf',
  json: 'application/json', html: 'text/html', htm: 'text/html', csv: 'text/csv',
  txt: 'text/plain', md: 'text/markdown',
};

export const guessMime = (name) => MIME_BY_EXT[getExt(name)] || 'application/octet-stream';

export const detectCategory = (typeProp, mime = '', name = '') => {
  const mt = (mime || '').toLowerCase();
  const ext = getExt(name);

  if (typeProp === 'image' || (mt.startsWith('image/') && ext !== 'svg') || (IMAGE_EXTENSIONS.has(ext) && ext !== 'svg')) return 'image';
  if (typeProp === 'video' || mt.startsWith('video/') || VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (mt.startsWith('audio/') || AUDIO_EXTENSIONS.has(ext)) return 'audio';
  if (ARCHIVE_EXTENSIONS.has(ext) || mt.includes('zip')) return 'archive';
  if (mt.includes('pdf') || ext === 'pdf') return 'pdf';
  if (OFFICE_EXTENSIONS.has(ext) || mt.includes('officedocument') || mt.includes('msword') || mt.includes('ms-excel') || mt.includes('ms-powerpoint')) return 'office';
  if (ext === 'html' || ext === 'htm' || ext === 'xhtml' || mt === 'text/html') return 'html';
  if (ext === 'svg' || mt === 'image/svg+xml') return 'svg';
  if (ext === 'md' || ext === 'markdown' || ext === 'mdx') return 'markdown';
  if (ext === 'json' || ext === 'jsonc' || mt.includes('application/json')) return 'json';
  if (ext === 'csv' || ext === 'tsv' || mt === 'text/csv') return 'csv';
  if (mt.startsWith('text/') || CODE_EXTENSIONS.has(ext)) return 'code';
  return 'unknown';
};

export const clampZoom = (v) => Math.max(0.5, Math.min(5, +v.toFixed(2)));

export const fmtSize = (b = 0) => {
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
};

export const parseCsv = (text, delimiter = ',') => {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') { cell += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell);
      cell = '';
    } else if ((ch === '\n' || (ch === '\r' && next === '\n')) && !inQuotes) {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (ch === '\r') i++;
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
};

export const renderSimpleMarkdown = (md = '') => {
  const lines = md.split('\n');
  return lines.map((line, i) => {
    if (line.startsWith('### ')) return <h3 key={i} className="text-lg font-bold mt-4 mb-1.5 text-white">{line.slice(4)}</h3>;
    if (line.startsWith('## ')) return <h2 key={i} className="text-xl font-bold mt-5 mb-2 text-white border-b border-white/10 pb-1">{line.slice(3)}</h2>;
    if (line.startsWith('# ')) return <h1 key={i} className="text-2xl font-extrabold mt-4 mb-2 text-white">{line.slice(2)}</h1>;
    if (line.startsWith('> ')) return <blockquote key={i} className="border-l-2 border-[var(--accent)] pl-3 my-2 text-white/75 italic">{line.slice(2)}</blockquote>;
    if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-5 list-disc text-white/85 my-0.5">{line.slice(2)}</li>;
    if (/^---+$/.test(line.trim())) return <hr key={i} className="my-4 border-white/15" />;
    if (!line.trim()) return <div key={i} className="h-2.5" />;
    return <p key={i} className="text-sm leading-relaxed text-white/85 my-1">{line}</p>;
  });
};

const KEYWORDS = /\b(import|export|from|default|const|let|var|function|return|if|else|for|while|switch|case|break|continue|class|extends|new|try|catch|finally|async|await|def|elif|pass|with|as|lambda|yield|fn|pub|mut|struct|enum|impl|match|use|mod|package|func|go|defer|chan|interface|type|public|private|protected|static|void|int|float|double|char|bool|boolean|string|String|true|false|null|None|nullptr|undefined|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN|CREATE|TABLE|DROP|ORDER|BY|GROUP|LIMIT|AND|OR|NOT)\b/g;

export const highlightLine = (line = '') => {
  const trimmed = line.trim();
  if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('--') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
    return <span className="text-emerald-400/75 italic">{line}</span>;
  }
  const parts = line.split(/("[^"]*"|'[^']*'|`[^`]*`)/g);
  return parts.map((part, idx) => {
    if (/^["'`]/.test(part)) return <span key={idx} className="text-amber-300">{part}</span>;
    const tokens = part.split(KEYWORDS);
    return tokens.map((tok, j) =>
      j % 2 === 1
        ? <span key={`${idx}-${j}`} className="text-sky-400 font-medium">{tok}</span>
        : <span key={`${idx}-${j}`}>{tok}</span>
    );
  });
};