import fs from 'fs';
import path from 'path';
import CognitiveToursApp from '../components/CognitiveToursApp';

// One presentation (pages-presentation): /<basePath>/<name>/ shows the app,
// view-only, on public/presentation/<name>/data.json. A page per folder there,
// made at build time; no other name is a page. Only a route in the
// presentation build (see next.config.ts).

export const dynamicParams = false;

export function generateStaticParams(): { name: string }[] {
  const dir = path.join(process.cwd(), 'public', 'presentation');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'data.json')))
    .map(d => ({ name: d.name }));
}

export default async function PresentationPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return <CognitiveToursApp presentation={name} />;
}
