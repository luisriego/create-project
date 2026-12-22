# HEXAGONAL ESTRICTO — edición modelo local

> Versión compacta de `hexagonal-strict.md`, pensada para modelos con contexto limitado
> y generación lenta. Sustituye placeholders, no diseñes.

## 0. Protocolo de trabajo (obligatorio)

1. **Un archivo por respuesta.** Nunca generes el contexto entero de golpe.
2. **Devuelve sólo el contenido del archivo**, precedido de una línea `// FILE: <ruta>`.
   Cero explicaciones, cero resúmenes, cero "aquí tienes".
3. Si te falta un dato de negocio (campos, longitudes, tipos), **pregunta en una línea y para**.
4. Al terminar cada archivo, no comentes. Espera la siguiente instrucción.
5. Si el repo ya tiene un archivo equivalente, **copia su estilo** aunque contradiga este doc.

Placeholders: `{{Entity}}`=Product · `{{entity}}`=product · `{{Context}}`=Product · `{{table}}`=product

## 1. Regla de dependencias

```
Infrastructure ──► Application ──► Domain
```

`Domain` no importa NADA de Symfony, Doctrine, HTTP ni de otro Context.
`Application` importa sólo `Domain`. `Infrastructure` puede importar ambos.

## 2. Archivos de un contexto (genera en este orden)

```
src/Context/{{Context}}/
  Domain/
    {{Entity}}.php                 1. aggregate
    {{Entity}}Id.php               2. VO id
    {{Entity}}{{Campo}}.php        3. un VO por campo string
    {{Entity}}Repository.php       4. interface
  Application/UseCase/Create{{Entity}}/
    Create{{Entity}}Command.php    5.
    {{Entity}}Creator.php          6.
    Create{{Entity}}CommandHandler.php  7.
  Infrastructure/
    Persistence/Doctrine/Doctrine{{Entity}}Repository.php  8.
    Persistence/Doctrine/{{Entity}}.orm.xml                9.
    Http/Dto/Create{{Entity}}RequestDto.php                10.
    Http/Controller/{{Entity}}CreatorPutController.php     11.
    Http/routes.yaml                                       12.
  {{entity}}.yaml                                          13. DI
```

## 3. Campos de auditoría — ya existen, NO los pidas ni los declares

`id`, `isActive`, `createdAt`, `updatedAt` los pone siempre el aggregate.
Si alguien los propone como campo de negocio, **descártalos en silencio**.
Declararlos dos veces produce `Cannot redeclare ...::$createdAt` y Symfony no arranca.

## 4. Aggregate

```php
<?php

declare(strict_types=1);

namespace App\Context\{{Context}}\Domain;

use App\Shared\Domain\AggregateRoot;
use DateTime;
use DateTimeImmutable;

class {{Entity}} extends AggregateRoot
{
    private string $id;
    private string $name;          // un campo por propiedad
    private ?bool $isActive = false;
    private ?DateTimeImmutable $createdAt;
    private ?DateTime $updatedAt = null;

    public function __construct(string $id, string $name)
    {
        $this->id = $id;
        $this->name = $name;
        $this->isActive = false;   // intencional: se activa con un caso de uso explícito
        $this->createdAt = new DateTimeImmutable();
    }

    public static function create({{Entity}}Id $id, {{Entity}}Name $name): self
    {
        return new self($id->value(), $name->value());
    }

    public function id(): string { return $this->id; }
    // un getter sin prefijo get por cada propiedad

    public function markAsUpdated(): void
    {
        $this->updatedAt = new DateTime();
    }
}
```

Reglas: clase **no `final`** (Doctrine hace proxies). Propiedades `private`.
Getters sin `get`. **Sin setters.** El constructor recibe escalares; `create()` recibe VOs.

## 5. Value Objects

```php
// {{Entity}}Id.php
final readonly class {{Entity}}Id extends Uuid {}   // use App\Shared\Domain\ValueObject\Uuid;

// {{Entity}}Name.php
final readonly class {{Entity}}Name extends StringValueObject
{
    public function __construct(string $value)
    {
        $this->ensureIsValid($value);
        parent::__construct($value);
    }

    private function ensureIsValid(string $value): void
    {
        if (mb_strlen($value) < 1) {
            throw new InvalidArgumentException('The name must not be empty.');
        }

        if (mb_strlen($value) > 100) {
            throw new InvalidArgumentException(
                sprintf('The name must not exceed %d characters', 100),
            );
        }
    }
}
```

Un VO por campo `string`. Los `int`, `bool` y fechas van como escalar, sin VO.
La excepción es **siempre** `App\Shared\Domain\Exception\InvalidArgumentException`,
nunca la nativa de PHP.

## 6. Repositorio

```php
// Domain/{{Entity}}Repository.php  — interface, sin Doctrine
interface {{Entity}}Repository
{
    public function save({{Entity}} ${{entity}}, bool $flush = true): void;

    public function findOneByIdOrFail(string $id): {{Entity}};

    /** @return {{Entity}}[] */
    public function findAll(): array;
}
```

La implementación vive en `Infrastructure/Persistence/Doctrine/Doctrine{{Entity}}Repository.php`:

```php
#[AsAlias({{Entity}}Repository::class)]
final class Doctrine{{Entity}}Repository extends ServiceEntityRepository implements {{Entity}}Repository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, {{Entity}}::class);
    }
}
```

`findOneByIdOrFail` lanza `ResourceNotFoundException::createFromClassAndId({{Entity}}::class, $id)`.

## 7. Caso de uso

- `Create{{Entity}}Command`: DTO inmutable, `private` promovidas + getters. Sin lógica.
- `{{Entity}}Creator`: `__invoke(VOs...)` → `{{Entity}}::create(...)` → `$repository->save()`.
- `Create{{Entity}}CommandHandler`: `__invoke(Command)`, convierte escalares a VOs, llama al Creator.
  Se registra con `tags: ['messenger.message_handler']`.

**Los campos que el Command acepta deben llegar al aggregate.** Si un campo está en el
Command pero el Creator no lo pasa, se pierde en silencio: eso es un bug, no el patrón.

## 8. HTTP

- **Crear es `PUT`**, no `POST`: el cliente manda el UUID en la ruta.
- Ruta: `PUT /api/{{entity}}s/{id}`.
- El controlador sólo: DTO → Command → `$commandBus->dispatch()` → `new JsonResponse(null, 201)`.
- Validación de entrada en el `RequestDto`, lanzando
  `App\Shared\Domain\Exception\InvalidArgumentException::createFromMessage(...)`.

## 9. Doctrine XML

```xml
<entity name="App\Context\{{Context}}\Domain\{{Entity}}" table="{{table}}"
        repository-class="App\Context\{{Context}}\Infrastructure\Persistence\Doctrine\Doctrine{{Entity}}Repository">
    <id name="id" type="string" length="36" />
    <field name="name" column="name" type="string" length="100" />
    <field name="isActive" column="is_active" type="boolean" />
    <field name="createdAt" column="created_at" type="datetime_immutable" />
    <field name="updatedAt" column="updated_at" type="datetime" nullable="true" />
</entity>
```

`repository-class` apunta a la **implementación Doctrine**, nunca a la interface del Domain.
Nada de `<generator>`: el id lo trae el cliente.

## 10. Relaciones — siempre FK escalar

Una relación `{{Entity}} → Other` se declara como **propiedad `string $otherId`**, no como objeto.

```php
private string $categoryId = '';
public function categoryId(): string { return $this->categoryId; }
```

```xml
<field name="categoryId" column="category_id" type="string" length="36" />
```

Sin `<many-to-one>`, sin `target-entity`, sin importar la clase del otro contexto.

## 11. Tipos

| Entrada | PHP | Doctrine | Columna |
|---|---|---|---|
| string | `string` | `string` (+`length`) | snake_case |
| int | `int` | `integer` | snake_case |
| bool | `bool` | `boolean` | snake_case |
| date | `DateTimeImmutable` | `datetime_immutable` | snake_case |
| dinero | `int` (céntimos) | `integer` | `*_cents` |
| FK | `string` | `string` length 36 | `*_id` |

Nombres: clases `PascalCase`, propiedades `camelCase`, tablas y columnas `snake_case`.

## 12. Prohibido

1. `use Doctrine\`, `use Symfony\` o `#[ORM\...]` dentro de `Domain/`.
2. Importar clases de otro `Context\` (usa el id escalar).
3. Anotaciones/atributos de mapping: el mapping es **sólo XML**.
4. Setters genéricos o propiedades `public`.
5. Redeclarar `id`, `isActive`, `createdAt`, `updatedAt`.
6. Lógica de negocio en el controlador o en el Command.
7. Inventar la firma del repositorio: es `save(..., bool $flush = true)` y `findOneByIdOrFail(string $id)`.

## 13. Autocomprobación (6 puntos, en silencio)

1. ¿`Domain/` sin imports de Symfony/Doctrine/otro Context?
2. ¿Auditoría declarada exactamente una vez?
3. ¿`repository-class` apunta a `Doctrine{{Entity}}Repository`?
4. ¿Las relaciones son `string $xId`?
5. ¿Crear es `PUT` y devuelve 201?
6. ¿Todo campo del Command llega al aggregate?

Reporta **sólo** los puntos que fallen, en una línea cada uno. Si pasan todos, no digas nada.
