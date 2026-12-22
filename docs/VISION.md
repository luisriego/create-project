# create-symfony-api — Visión del Proyecto

> Documento fundacional. Toda decisión de arquitectura, código y roadmap debe alinearse con esto.

## El Objetivo (El "Por qué")

Eliminar la fricción y la inconsistencia al iniciar un nuevo proyecto Symfony.

Crear un proyecto API con arquitectura hexagonal suele implicar:

1. Clonar un repo base o empezar de cero
2. Montar Docker, config de Symfony y Doctrine a mano
3. Repetir la misma estructura de capas en cada bounded context
4. Mantener convenciones (mapeo ORM, eventos, normalizers) consistentes en todo el código

Esto es propenso a errores humanos y pierde tiempo.

### La Meta

Crear una herramienta de línea de comandos (CLI) llamada **`create-symfony-api`** que, con un solo comando, genere un proyecto **100% funcional**, con:

- **Arquitectura hexagonal / DDD** con bounded contexts y capas claras
- Docker, Symfony y base de datos configurados según tus elecciones
- **Sin** ningún dominio de negocio: el scaffold nace vacío

…listo para que **tú** definas tus propios contextos y entidades.

---

## Qué genera este CLI

| Capa | Qué hace el CLI | Ejemplo |
|------|-----------------|---------|
| **Infraestructura** | Genera la capa técnica compartida | `Shared/`, Docker, Makefile, `config/` base, Messenger, listeners |
| **Patrones** | Plantillas EJS + generadores que **replican la forma**, no el contenido | Estructura de `Context/{Nombre}/`, AggregateRoot, VOs, UseCase, `.orm.xml`, `{context}.yaml` |
| **Dominio de negocio** | **No genera nada.** Lo crea el desarrollador o `create-entity` | Tus campos, tus agregados, tus reglas |

---

## Cómo lo hacemos (La Estrategia)

**No** escribimos Symfony desde cero en TypeScript.

Usamos **scaffolding basado en plantillas + generadores**:

```
┌─────────────┐     ┌──────────────────────┐     ┌─────────────────────┐
│   INPUT     │ ──► │   ENGINE (EJS + TS)  │ ──► │   OUTPUT            │
│  preguntas  │     │  infra + patrones    │     │  app vacía + tus    │
│  + entidad  │     │                      │     │  contextos generados│
└─────────────┘     └──────────────────────┘     └─────────────────────┘
```

1. **`create-symfony-api`** — Proyecto con infra completa + `src/Context/` vacío (salvo módulos opcionales genéricos, como el contexto de autenticación User).
2. **`create-symfony-api create-entity`** — Nuevo bounded context con **tu** nombre y **tus** campos, siguiendo siempre el mismo patrón de contexto.

---

## Roadmap

### Fase 1: El Motor de Preguntas — ✅ Completado

CLI con Commander + Inquirer → `ProjectConfig` tipado.

### Fase 2: Plantillas de infraestructura — ✅ Completado

`templates/base/` = capa técnica compartida (Shared, Docker, config Symfony).
`templates/optional/user/` = contexto de autenticación JWT genérico (registro, activación, reset de contraseña).

### Fase 3: Generador de contextos — ⚠️ Parcial (Create use case + Doctrine + YAML)

- `create-entity` genera el patrón de contexto completo para Create: Domain, UseCase, Infrastructure, `{context}.yaml`, `.orm.xml`, parches en config.
- Pendiente: más use cases (Find, Update), eventos de dominio, Normalizer.

### Fase 4: Post-generación — ⏳ Pendiente

`docker compose up`, `composer install`, esquema listo al salir.

---

## Stack técnico de la CLI

| Herramienta | Uso |
|-------------|-----|
| TypeScript | Tipado de `ProjectConfig`, `EntityConfig` |
| Commander | CLI |
| Inquirer | Preguntas interactivas |
| EJS | Plantillas de infra y de patrones |
| fs-extra | Escritura de archivos |
| Vitest | Tests |

---

## Principios de diseño

1. **Arquitectura como convención** — La forma (carpetas, capas, convenciones) es fija; el contenido (campos, reglas, contextos) lo defines tú.
2. **Un patrón de contexto** — Todos los bounded contexts comparten la misma estructura; no hay plantillas distintas por dominio.
3. **Infra sí, negocio no** — `Shared/`, Docker y config base se generan; ningún contexto de negocio se incluye en el scaffold.
4. **Configuración tipada** — `ProjectConfig` y `EntityConfig` en TypeScript.
5. **Cero sorpresas** — El esqueleto generado compila y levanta Docker; tu dominio crece con `create-entity` o a mano.