# create-project
# create-matisse-api

An interactive CLI for scaffolding Symfony APIs with the Matisse hexagonal architecture.

The goal is to remove the repetitive work of cloning a reference repository, deleting example business code, and updating framework and infrastructure settings. This CLI generates infrastructure from templates and bounded-context patterns, while leaving the application domain for you to define.

> Matisse.Api.Sf is an architecture reference, not a package or a domain implementation to copy into every project.

## Features

- Interactive project creation with Commander and Inquirer
- Symfony infrastructure based on Matisse conventions
- PHP 8.3 or 8.4
- PostgreSQL, PostgreSQL with pgvector, or MySQL
- Apache or Nginx
- Optional Caddy HTTPS reverse proxy
- Optional PHP extensions
- Optional generic application auth module
- Hexagonal bounded-context generation
- Create-use-case, Doctrine repository, XML mapping, routes, and Symfony configuration updates
- Optional Ollama suggestions for entity fields

## Architecture principle

Matisse provides the infrastructure and the shape of a bounded context. It does not provide reusable business domain code for this CLI.

| Area | How it is handled |
| --- | --- |
| Shared infrastructure | Adapted into project templates |
| Docker, Symfony config, and Makefile | Generated and parameterized |
| Bounded-context structure | Recreated from Matisse's common pattern |
| Business domain | Created from your entity and field choices |

The project name and fields you choose are used to generate a new implementation. Existing Matisse contexts such as Account, User, Expense, Gas, and Slip are examples for understanding the pattern, not copied into the new application.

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

- Node.js
- npm
- TypeScript 7.0.1-rc, installed from the project dependencies

For a generated project:

- Docker
- Docker Compose
- GNU Make
- Composer is installed through the generated Docker environment

## Installation

Clone this repository and install the CLI locally:

```bash
git clone https://github.com/luisriego/create-project.git
cd create-project
npm install
npm run build
npm link
```

This exposes both executable names:

- `create-matisse-api`
- `create-project`

## Create a project

Run the CLI with a new project name:

```bash
create-matisse-api my-api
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
create-matisse-api create-entity Product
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

### Ollama suggestions

When Ollama is available, the entity flow can suggest fields and types. The defaults are:

- Host: `http://localhost:11434`
- Model: `qwen2.5-coder:7b`

Override the host or model for a command:

```bash
create-matisse-api create-entity Product \
  --ollama-host http://localhost:11434 \
  --ollama-model qwen2.5-coder:7b
```

Disable Ollama suggestions:

```bash
create-matisse-api create-entity Product --no-ollama
```

Environment variables are also supported:

```bash
export CREATE_PROJECT_OLLAMA_HOST=http://localhost:11434
export CREATE_PROJECT_OLLAMA_MODEL=qwen2.5-coder:7b
export CREATE_PROJECT_OLLAMA_TIMEOUT_MS=120000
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
│   ├── VISION.md
│   └── REFERENCE.md
├── prompts/
├── bin/
│   └── create-matisse-api.mjs
├── scripts/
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
- [Architecture reference](docs/REFERENCE.md)
- [AI and repository instructions](AGENTS.md)

## Matisse reference

- GitHub: <https://github.com/luisriego/Matisse.Api.Sf>

Before changing templates or context generators, read the real Matisse implementation and its conventions. Account, User, Income, Expense, Gas, Slip, and other contexts are examples of the shared pattern, not source code to copy directly.

## Current status

| Area | Status |
| --- | --- |
| Interactive project CLI | Implemented |
| Base Symfony and Docker templates | Partial |
| Create bounded-context use case | Implemented |
| Doctrine repository and mapping | Implemented |
| Symfony service and route patches | Implemented |
| Optional auth module | Present, but currently based on an older domain implementation |
| Find and Update use cases | Planned |
| Domain events and normalizers | Planned |
| Automatic post-generation start step | Planned |
