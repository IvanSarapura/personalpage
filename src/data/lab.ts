export interface LabProject {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly description: string;
  readonly href?: string;
  readonly image?: {
    readonly src: string;
    readonly alt: string;
    readonly width: number;
    readonly height: number;
  };
}

// Demonstration entries: replace with verified projects and media when available.
const exampleTitles = [
  'Pocket Pal',
  'Live Coursors',
  'Dial',
  'Polka Dots',
  'Heart',
  'ThreeJs Scene',
  'Dynamic Scrollbar',
  'Rotating Gallery',
  'Parte-Up',
  'Vocal Orb',
  'Paper Posters',
];

export const labProjects: readonly LabProject[] = exampleTitles.map((title, index) => {
  const number = String(index + 1).padStart(2, '0');
  return {
    id: `example-${number}`,
    title,
    category: 'Ejemplo',
    description: 'Contenido de ejemplo pendiente de reemplazar.',
  };
});

const ids = new Set<string>();
function isSafeDestination(href: string): boolean {
  if (/[\\\u0000-\u0020\u007f]/.test(href)) return false;
  if (href.startsWith('/')) return !href.startsWith('//');
  try {
    const url = new URL(href);
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

for (const project of labProjects) {
  if (!project.id || ids.has(project.id))
    throw new Error(`Invalid or duplicate Lab ID: ${project.id}`);
  if (project.href && !isSafeDestination(project.href)) {
    throw new Error(`Invalid Lab project destination: ${project.id}`);
  }
  ids.add(project.id);
}
