# create-symfony-api

An interactive CLI for scaffolding professional, modular Symfony projects with a hexagonal (DDD) architecture.

The goal is to remove the repetitive setup work when starting a new API: the CLI generates infrastructure from templates and bounded-context patterns, while leaving the application domain for you to define.

## Features

- Interactive project creation with Commander and Inquirer
- Symfony infrastructure with hexagonal/DDD conventions
- PHP 8.3 or 8.4
- PostgreSQL, PostgreSQL with pgvector, or MySQL
- Apache or Nginx
- Optional Caddy HTTPS reverse proxy
- Optional PHP extensions
- Optional generic application auth module (JWT)
- Hexagonal bounded-context generation
- Create-use-case, Doctrine repository, XML mapping, routes, and Symfony configuration updates
- Optional llama server suggestions for entity fields (OpenAI-compatible API on port 11434)

## Architecture principle

The CLI provides the infrastructure and the shape of a bounded context. It never provides business domain code: the scaffold ships empty.

| Area | How it is handled |
| --- | --- |
| Shared infrastructure | Generated into project templates |
| Docker, Symfony config, and Makefile | Generated and parameterized |
| Bounded-context structure | Recreated from the common hexagonal pattern |
| Business domain | Created from your entity and field choices |

The project name and fields you choose are used to generate a new implementation. The domain is yours to define — the CLI only ever generates the pattern, never domain content.

## Generated bounded-context structure

```text
src/Context/{Context}/
├── {context}.yaml
├── Domain/
│   ├── {Entity}.php
│   ├── {Entity}Id.php
│   ├── {Entity}Repository.php
│   └── value objects
├── Application/
│   └── UseCase/
│       └── Create{Entity}/
└── Infrastructure/
    ├── Http/
    ├── Persistence/Doctrine/
    └── routes.yaml
```

## Requirements

For CLI development:

- Node.js >= 20
- npm
- TypeScript 7.0.1-rc, installed from the project dependencies

For a generated project:

- Docker
- Docker Compose
- GNU Make
- Composer is installed through the generated Docker environment

## Installation

Run without installing:

```bash
npm create symfony-api my-api
```

Or clone this repository and install the CLI locally:

```bash
git clone git@github.com:luisriego/create-project.git
cd create-project
npm install
npm run build
npm link
```

This exposes the `create-symfony-api` executable.

## Create a project

Run the CLI with a new project name:

```bash
create-symfony-api my-api
```

The CLI asks for:

- PHP version
- Database
- Web server
- Optional Caddy proxy
- Optional PHP extensions
- Optional auth module
- Whether to create the first entity/context immediately

Start the generated application:

```bash
cd my-api
make start
```

The generated environment uses the project-specific Docker service names and exposes the API on port `1000` by default.

## Create an entity or bounded context

Run this command inside an existing generated Symfony project:

```bash
create-symfony-api create-entity Product
```

The interactive flow asks for:

- Entity fields
- Field types: `string`, `int`, `float`, `bool`, or `datetime`
- Nullable fields
- String length
- Optional relations

The generator creates:

- Aggregate root and entity ID
- String value objects
- Repository interface
- Create command, handler, and service
- Doctrine repository
- Doctrine XML mapping
- HTTP request DTO and controller
- Context routes
- Context service configuration
- Symfony service and Doctrine mapping patches

Example output:

```text
src/Context/Product/
├── product.yaml
├── Domain/
│   ├── Product.php
│   ├── ProductId.php
│   ├── ProductRepository.php
│   └── ProductName.php
├── Application/
│   └── UseCase/CreateProduct/
│       ├── CreateProductCommand.php
│       ├── CreateProductCommandHandler.php
│       └── ProductCreator.php
└── Infrastructure/
    ├── Http/
    │   ├── Controller/
    │   ├── Dto/
    │   └── routes.yaml
    └── Persistence/Doctrine/
        ├── DoctrineProductRepository.php
        └── Product.orm.xml
```

### Llama suggestions

When an OpenAI-compatible llama server is available (e.g. llama.cpp server), the entity flow can suggest fields and types. The defaults are:

- Host: `http://localhost:11434`
- Model: first model served by the server (override with `--llama-model`)

Override the host or model for a command:

```bash
create-symfony-api create-entity Product \
  --llama-host http://localhost:11434 \
  --llama-model qwen2.5-coder-7b-instruct
```

Disable llama suggestions:

```bash
create-symfony-api create-entity Product --no-llama
```

Environment variables are also supported:

```bash
export CREATE_PROJECT_LLAMA_HOST=http://localhost:11434
export CREATE_PROJECT_LLAMA_MODEL=qwen2.5-coder-7b-instruct
export CREATE_PROJECT_LLAMA_TIMEOUT_MS=120000
```

## Project structure

```text
.
├── src/
│   ├── index.ts             # CLI entry point
│   ├── generator.ts         # Project scaffolding engine
│   ├── entity-session.ts    # Interactive entity workflow
│   ├── entity-generator.ts  # Bounded-context file generator
│   ├── entity-prompts.ts    # Entity field and relation prompts
│   └── types.ts             # ProjectConfig and EntityConfig
├── templates/
│   ├── base/                # Base Symfony and Docker infrastructure
│   ├── entity/              # Hexagonal context templates
│   └── optional/            # Caddy, Nginx, pgvector, and auth modules
├── docs/
│   └── VISION.md
├── prompts/
├── bin/
│   └── create-symfony-api.mjs
├── package.json
└── tsconfig.json
```

## Development

```bash
npm install
npm run typecheck
npm run build
npm test
```

Run the CLI directly without a compiled `dist` directory:

```bash
npm run dev -- my-api
```

Available scripts:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the CLI with `tsx` |
| `npm run dev:watch` | Run the CLI with file watching |
| `npm run typecheck` | Type-check without emitting files |
| `npm run build` | Compile `src` into `dist` |
| `npm test` | Run the Vitest suite |

## Documentation

- [Vision and roadmap](docs/VISION.md)
- [AI and repository instructions](AGENTS.md)

## Current status

| Area | Status |
| --- | --- |
| Interactive project CLI | Implemented |
| Base Symfony and Docker templates | Implemented |
| Create bounded-context use case | Implemented |
| Doctrine repository and mapping | Implemented |
| Symfony service and route patches | Implemented |
| Optional JWT auth module | Implemented (generic) |
| Find and Update use cases | Planned |
| Domain events and normalizers | Planned |
| Automatic post-generation start step | Planned |

## License

MIT