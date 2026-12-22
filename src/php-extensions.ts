export type PhpExtensionId =
  | 'gd'
  | 'imagick'
  | 'intl'
  | 'bcmath'
  | 'redis'
  | 'soap'
  | 'exif'
  | 'pcntl';

interface PhpExtensionDefinition {
  label: string;
  apt?: readonly string[];
  configure?: string;
  install: string;
  composer: string;
  method: 'install' | 'pecl';
}

export const PHP_EXTENSIONS: Record<PhpExtensionId, PhpExtensionDefinition> = {
  gd: {
    label: 'GD — Imágenes (resize, thumbnails, JPEG/PNG/WebP)',
    apt: ['libpng-dev', 'libjpeg62-turbo-dev', 'libfreetype6-dev', 'libwebp-dev'],
    configure: 'docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp',
    install: 'gd',
    composer: 'ext-gd',
    method: 'install',
  },
  imagick: {
    label: 'Imagick — Imágenes avanzadas (ImageMagick)',
    apt: ['libmagickwand-dev'],
    install: 'imagick',
    composer: 'ext-imagick',
    method: 'pecl',
  },
  intl: {
    label: 'Intl — Internacionalización (fechas, locales, collate)',
    apt: ['libicu-dev'],
    install: 'intl',
    composer: 'ext-intl',
    method: 'install',
  },
  bcmath: {
    label: 'BCMath — Matemática de precisión arbitraria',
    install: 'bcmath',
    composer: 'ext-bcmath',
    method: 'install',
  },
  redis: {
    label: 'Redis — Cliente Redis (caché, colas)',
    install: 'redis',
    composer: 'ext-redis',
    method: 'pecl',
  },
  soap: {
    label: 'SOAP — Servicios web SOAP',
    apt: ['libxml2-dev'],
    install: 'soap',
    composer: 'ext-soap',
    method: 'install',
  },
  exif: {
    label: 'EXIF — Metadatos de imágenes (GPS, cámara)',
    install: 'exif',
    composer: 'ext-exif',
    method: 'install',
  },
  pcntl: {
    label: 'PCNTL — Control de procesos (workers, señales)',
    install: 'pcntl',
    composer: 'ext-pcntl',
    method: 'install',
  },
};

export interface PhpExtensionBuildPlan {
  aptPackages: string[];
  configureCommands: string[];
  dockerExtInstall: string[];
  peclExtensions: string[];
  composerExtensions: string[];
}

export function getPhpExtensionChoices(): { value: PhpExtensionId; name: string }[] {
  return (Object.entries(PHP_EXTENSIONS) as [PhpExtensionId, PhpExtensionDefinition][]).map(
    ([value, def]) => ({ value, name: def.label }),
  );
}

export function formatPhpExtensionLabels(selected: PhpExtensionId[]): string[] {
  return selected.map((id) => {
    const def = PHP_EXTENSIONS[id];
    if (!def) {
      return id;
    }

    return def.label.split(' — ')[0] ?? id;
  });
}

export function formatPhpExtensionsSummary(
  selected: PhpExtensionId[],
  databaseDriver: 'pdo_mysql' | 'pdo_pgsql' = 'pdo_mysql',
): string {
  const base = `base: zip, ${databaseDriver}, xdebug`;

  if (selected.length === 0) {
    return `ninguno extra (solo ${base})`;
  }

  return `${formatPhpExtensionLabels(selected).join(', ')} (+ ${base})`;
}

export function resolvePhpExtensions(selected: PhpExtensionId[]): PhpExtensionBuildPlan {
  const aptPackages = new Set<string>();
  const configureCommands: string[] = [];
  const dockerExtInstall: string[] = [];
  const peclExtensions: string[] = [];
  const composerExtensions: string[] = [];

  for (const id of selected) {
    const def = PHP_EXTENSIONS[id];
    if (!def) {
      continue;
    }

    def.apt?.forEach((pkg) => aptPackages.add(pkg));

    if (def.configure) {
      configureCommands.push(def.configure);
    }

    if (def.method === 'pecl') {
      peclExtensions.push(def.install);
    } else {
      dockerExtInstall.push(def.install);
    }

    composerExtensions.push(def.composer);
  }

  return {
    aptPackages: [...aptPackages].sort(),
    configureCommands,
    dockerExtInstall,
    peclExtensions,
    composerExtensions,
  };
}
