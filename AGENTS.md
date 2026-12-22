# AGENTS.md — create-symfony-api

Instrucciones para agentes de IA que trabajen en este repositorio.

## Fuente de verdad

Lee **`docs/VISION.md`** para la visión completa del proyecto y el roadmap.

## Resumen ejecutivo

| | |
|---|---|
| **Qué es** | CLI `create-symfony-api` para generar proyectos Symfony Hexagonal/DDD |
| **Por qué** | Eliminar el setup repetitivo al iniciar cada proyecto |
| **Cómo** | Infra y patrones desde plantillas EJS + generadores; el dominio de negocio lo define el usuario |
| **Fase actual** | Infra completa ✅ — `create-entity` aplica el patrón común de contexto |

## Estructura del repo

```
src/
  index.ts             # CLI: Commander + Inquirer → ProjectConfig
  generator.ts         # Motor de generación de proyecto
  entity-generator.ts  # Generador de bounded contexts
  types.ts             # ProjectConfig y EntityConfig
templates/             # Plantillas EJS (base + optional/*)
prompts/               # Prompt de arquitectura hexagonal para el proyecto generado
docs/
  VISION.md            # Visión completa del proyecto
```

## Comandos

TypeScript del proyecto: **7.0.1-rc** (fijado en `package.json`).

```bash
npm run typecheck  # tsc --noEmit
npm run build      # Compilar a dist/
npm run test       # Vitest
npm run dev        # CLI sin build previo
```

## Reglas

1. **Arquitectura como convención, dominio del usuario** — La infra (`Shared/`, Docker, config) y la forma del contexto se generan; ningún contexto de negocio se incluye en el scaffold.
2. **Un patrón de contexto** — Todos los bounded contexts comparten la misma estructura; las plantillas replican la forma, nunca contenido de dominio.
3. Imports locales usan extensión `.js` (convención ESM + TypeScript).
4. Toda configuración pasa por `ProjectConfig` / `EntityConfig`.
5. Código y comentarios en inglés; los mensajes del CLI pueden estar en español.