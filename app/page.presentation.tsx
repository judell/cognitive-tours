import fs from 'fs';
import path from 'path';
import Link from 'next/link';

// The presentation build's index (pages-presentation): one link per
// presentation, a folder public/presentation/<name>/ holding data.json, read
// at build time. With exactly one, the page also forwards to it at once.
// Only a route in the presentation build (see next.config.ts).

function presentationNames(): string[] {
  const dir = path.join(process.cwd(), 'public', 'presentation');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'data.json')))
    .map(d => d.name)
    .sort();
}

export default function PresentationIndex() {
  const names = presentationNames();
  return (
    <main className="mx-auto max-w-xl p-8 flex flex-col gap-4">
      {/* Relative to this page (trailingSlash), so the base path needs no spelling out. */}
      {names.length === 1 && <meta httpEquiv="refresh" content={`0; url=${names[0]}/`} />}
      <h1 className="text-2xl font-bold">Cognitive Tours</h1>
      <p className="text-gray-600">View-only presentations</p>
      {names.length === 0 ? (
        <p className="text-gray-500">No presentations yet.</p>
      ) : (
        <ul className="list-disc pl-6 flex flex-col gap-1">
          {names.map(name => (
            <li key={name}>
              <Link href={`/${name}/`} className="text-blue-600 hover:underline">
                {name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
