# Plantillas — create-symfony-api

Esta carpeta contiene la estructura base que se copia al generar un proyecto.

## Estructura

```
templates/
├── base/              # Siempre se copia
│   ├── *.ejs          # Archivos procesados con EJS
│   └── ...            # Archivos estáticos (copia directa)
└── optional/
    ├── caddy/         # Solo si includeCaddy = true
    └── user/          # Context/User — auth JWT (si includeUserContext)
```

## Variables EJS disponibles

Todas las plantillas reciben el contexto de `TemplateContext` (`src/template-context.ts`):

| Variable | Tipo | Origen |
|----------|------|--------|
| `projectName` | string | Nombre del proyecto (argumento CLI) |
| `phpVersion` | string | `"8.3"` o `"8.4"` |
| `database` | string | `"pgvector"`, `"postgres"` o `"mysql"` |
| `includeCaddy` | boolean | Reverse proxy HTTPS (delante de Apache/Nginx) |
| `webServer` | string | `"apache"` o `"nginx"` (PHP-FPM) |
| `includeUserContext` | boolean | Pregunta interactiva |
| `phpExtensions` | string[] | Complementos PHP (`gd`, `imagick`, `intl`, `bcmath`, `redis`, `soap`, `exif`, `pcntl`) |
| `appServiceName` | string | `{projectName}-app` |
| `dbServiceName` | string | `{projectName}-db` |
| `networkName` | string | `{projectName}-network` |
| `databaseImage` | string | Imagen Docker según BD |
| `databaseDriver` | string | `"pdo_pgsql"` o `"pdo_mysql"` |
| `databaseUrl` | string | URL Doctrine (host = servicio BD) |
| `dbHostPort` | string | Puerto host BD (`5433` PostgreSQL, `3306` MySQL) |
| `includePgvectorInit` | boolean | Script init pgvector |
| `includeOllamaVolume` | boolean | Volumen `ollama_data` (solo pgvector) |
| `appSecret` | string | Secret aleatorio generado |

## Comandos Make del proyecto generado

Tras `make start`, los atajos disponibles incluyen:

| Comando | Descripción |
|---------|-------------|
| `make start` | build + up + composer install |
| `make help` | Lista todos los comandos |
| `make bash` | Shell en el contenedor PHP |
| `make console CMD="..."` | Ejecuta `bin/console` |
| `make schema-update` | Sincroniza esquema Doctrine |
| `make db-shell` | Cliente SQL (mysql/psql) |
| `make logs-app` | Logs solo del servicio PHP |

## Condicionales EJS

```ejs
<% if (database === 'mysql') { -%>
  # configuración MySQL
<% } else { -%>
  # configuración PostgreSQL
<% } -%>

<% if (includeCaddy) { -%>
  # servicio Caddy
<% } -%>
```

## Archivos `.ejs`

- Entrada: `docker-compose.yml.ejs`
- Salida generada: `docker-compose.yml` (sin `.ejs`)
