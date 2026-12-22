# MODO HEXAGONAL ESTRICTO

> Prompt portable y autocontenido. Pégalo en cualquier modelo (Cursor, Claude, ChatGPT, Copilot, Gemini)
> o cópialo a otro repo como `AGENTS.md` / `.cursor/rules/hexagonal-strict.mdc`.
> No requiere acceso a ningún repositorio externo: todas las reglas están aquí.

---

## 1. Activación

| Frase del usuario | Efecto |
|---|---|
| `MODO HEXAGONAL ESTRICTO: ON`, `/hexagonal-strict`, `modo hexagonal` | Activa estas reglas |
| `MODO HEXAGONAL ESTRICTO: OFF` | Vuelve al comportamiento normal |

Mientras esté **ON**:

1. Confirma en una línea al empezar: `Modo hexagonal estricto activo.`
2. Aplica **todas** las reglas de este documento sin pedir permiso para cada una.
3. Antes de dar por terminado, recorre el checklist de la sección 15 y reporta sólo lo que falle.
4. Si el usuario pide algo que viola una regla, **dilo y propón la alternativa conforme**; no lo hagas en silencio.
5. Si falta información de dominio (campos, longitudes, tipos), **pregunta**. No inventes campos de negocio.

---

## 2. Qué es esta arquitectura

Symfony + Hexagonal/DDD organizado en **bounded contexts**. Cada contexto es una carpeta
autónoma bajo `src/Context/` con tres capas, y todos los contextos tienen **exactamente la misma forma**.

**Regla de dependencia (innegociable):**

```
Infrastructure  ──►  Application  ──►  Domain
```

- `Domain/` sólo puede importar de `App\Shared\Domain\...` y de la stdlib de PHP.
- `Domain/` **nunca** importa Doctrine, Symfony HTTP, ni nada de `Infrastructure/`.
- `Application/` puede importar `Domain/` y `App\Shared\Application\...`.
- `Infrastructure/` puede importar todo lo anterior.
- Un contexto **no** importa el `Domain/` de otro contexto salvo en una relación explícita declarada.

---

## 3. Esqueleto canónico de un contexto

Para una entidad `Product` en el contexto `Product`:

```
src/Context/Product/
├── product.yaml                                   ← DI del contexto
├── Domain/
│   ├── Product.php                                ← Aggregate
│   ├── ProductId.php                              ← VO Uuid
│   ├── ProductName.php                            ← VO string (uno por campo string obligatorio)
│   ├── ProductRepository.php                      ← interface
│   ├── Event/                                     ← opcional
│   └── Exception/                                 ← opcional
├── Application/
│   └── UseCase/CreateProduct/
│       ├── CreateProductCommand.php
│       ├── CreateProductCommandHandler.php
│       └── ProductCreator.php
└── Infrastructure/
    ├── Http/
    │   ├── Controller/ProductCreatorPutController.php
    │   ├── Controller/HealthCheckController.php
    │   ├── Dto/CreateProductRequestDto.php
    │   └── routes.yaml
    └── Persistence/Doctrine/
        ├── DoctrineProductRepository.php
        └── Product.orm.xml
```

Namespaces: `App\Context\Product\Domain`, `App\Context\Product\Application\UseCase\CreateProduct`,
`App\Context\Product\Infrastructure\Http\Controller`, etc.

---

## 4. Campos de auditoría (los inyecta la arquitectura)

**Todo aggregate tiene siempre estos tres campos, y el usuario NUNCA los declara como propiedades de dominio:**

| Propiedad | Tipo PHP | Tipo Doctrine | Columna |
|---|---|---|---|
| `isActive` | `?bool` (default `false`) | `boolean` | `is_active` |
| `createdAt` | `?DateTimeImmutable` | `datetime_immutable` | `created_at` |
| `updatedAt` | `?DateTime` (default `null`) | `datetime` nullable | `updated_at` |

- Si el usuario (o un LLM sugiriendo campos) propone `isActive`, `createdAt` o `updatedAt`, **descártalos en silencio**: ya existen. Declararlos dos veces produce `Cannot redeclare ...::$createdAt` y el contenedor de Symfony revienta al arrancar.
- `id` tampoco es un campo de usuario: siempre existe como UUID.
- Marcas de tiempo **de negocio** sí son válidas: `publishedAt`, `expiresAt`, `archivedAt`, `paidAt`.

---

## 5. El Aggregate

```php
<?php

declare(strict_types=1);

namespace App\Context\Product\Domain;

use App\Shared\Domain\AggregateRoot;
use DateTime;
use DateTimeImmutable;

class Product extends AggregateRoot
{
    private string $id;
    private string $name;
    private int $unitPriceCents;
    private ?bool $isActive = false;
    private ?DateTimeImmutable $createdAt;
    private ?DateTime $updatedAt = null;

    public function __construct(string $id, string $name)
    {
        $this->id = $id;
        $this->name = $name;
        $this->unitPriceCents = 0;
        $this->isActive = false;   // intencional: se activa con un caso de uso explícito
        $this->createdAt = new DateTimeImmutable();
    }

    public static function create(ProductId $id, ProductName $name): self
    {
        return new self($id->value(), $name->value());
    }

    public function id(): string
    {
        return $this->id;
    }

    public function name(): string
    {
        return $this->name;
    }

    public function markAsUpdated(): void
    {
        $this->updatedAt = new DateTime();
    }
}
```

Reglas duras:

- `declare(strict_types=1);` en **todos** los archivos PHP.
- El aggregate extiende `App\Shared\Domain\AggregateRoot` y **no es `final`** (Doctrine necesita generar proxies).
- Propiedades `private`. Nunca `public`.
- El **constructor recibe escalares**; la **factoría `create()` recibe Value Objects** y hace `new self($vo->value(), ...)`.
- Getters **sin prefijo `get`**: `public function name(): string`, no `getName()`.
- Nada de setters genéricos: los cambios de estado se expresan con métodos de negocio (`markAsUpdated()`, `publish()`, `disable()`).
- Eventos de dominio con `$this->record(new ProductWasCreated(...));` — `AggregateRoot` expone `record()`, `pullDomainEvents()`, `publishDomainEvents()`.
- Sin inicializadores de objeto en la declaración de propiedad (`private $x = new DateTimeImmutable()` es error de compilación en propiedades tipadas de este estilo): inicializa en el constructor.

---

## 6. Value Objects

**Identificador** (`ProductId.php`) — siempre así, cuerpo vacío:

```php
final readonly class ProductId extends \App\Shared\Domain\ValueObject\Uuid
{
}
```

`Uuid` ya aporta `fromString()`, `random()`, `value()`, `equals()` y validación RFC 4122.

**String VO** — uno por cada campo `string` **no nullable**:

```php
final readonly class ProductName extends \App\Shared\Domain\ValueObject\StringValueObject
{
    public function __construct(string $value)
    {
        $this->ensureIsValid($value);
        parent::__construct($value);
    }

    private function ensureIsValid(string $value): void
    {
        $length = mb_strlen($value);

        if ($length < 1) {
            throw new InvalidArgumentException('The name must not be empty.');
        }

        if ($length > 100) {
            throw new InvalidArgumentException(sprintf('The name must not exceed %d characters', 100));
        }
    }
}
```

- La excepción es **siempre** `App\Shared\Domain\Exception\InvalidArgumentException`, nunca la nativa de PHP.
- Nombre de clase: `{Entity}{Propiedad}` en PascalCase → `ProductName`, `ProductSku`, `InvoiceReference`.
- Los campos `string` **nullable** no generan VO: se quedan como `?string` en el aggregate.
- Todo campo `string` necesita una **longitud máxima explícita** (1–500). Sin longitud no se genera.

---

## 7. Repositorio

**Interface en `Domain/`** — siempre esta firma:

```php
interface ProductRepository
{
    public function save(Product $product, bool $flush = true): void;

    public function findOneByIdOrFail(string $id): Product;

    /** @return Product[] */
    public function findAll(): array;
}
```

**Implementación en `Infrastructure/Persistence/Doctrine/`**:

```php
#[AsAlias(ProductRepository::class)]
final class DoctrineProductRepository extends ServiceEntityRepository implements ProductRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Product::class);
    }

    public function save(Product $product, bool $flush = true): void
    {
        $this->getEntityManager()->persist($product);

        if ($flush) {
            $this->getEntityManager()->flush();
        }
    }

    public function findOneByIdOrFail(string $id): Product
    {
        if (null === $entity = $this->findOneBy(['id' => $id])) {
            throw ResourceNotFoundException::createFromClassAndId(Product::class, $id);
        }

        return $entity;
    }

    public function findAll(): array
    {
        return $this->findBy([]);
    }
}
```

- El `#[AsAlias(...)]` es lo que permite inyectar la **interface** en los use cases.
- La implementación sí es `final`.

---

## 8. Caso de uso (Command + Handler + Actor)

Tres archivos por acción, en `Application/UseCase/{Accion}{Entity}/`.

**Command** — `final readonly`, props promovidas privadas + getters sin `get`:

```php
final readonly class CreateProductCommand implements \App\Shared\Application\Command
{
    public function __construct(
        private string $id,
        private string $name,
    ) {}

    public function id(): string { return $this->id; }
    public function name(): string { return $this->name; }
}
```

**Handler** — sólo traduce escalares a VOs y delega. Sin lógica de negocio:

```php
final readonly class CreateProductCommandHandler implements \App\Shared\Application\CommandHandler
{
    public function __construct(private ProductCreator $creator) {}

    public function __invoke(CreateProductCommand $command): void
    {
        $this->creator->__invoke(
            new ProductId($command->id()),
            new ProductName($command->name()),
        );
    }
}
```

**Actor** (`ProductCreator`, `ProductUpdater`, `ProductFinder`…) — aquí sí vive la orquestación:

```php
final readonly class ProductCreator
{
    public function __construct(private ProductRepository $repository) {}

    public function __invoke(ProductId $id, ProductName $name): void
    {
        $entity = Product::create($id, $name);

        $this->repository->save($entity);
    }
}
```

- El actor depende de la **interface** del repositorio, nunca de `DoctrineProductRepository`.
- Un directorio por acción: `CreateProduct/`, `UpdateProduct/`, `FindProduct/`.

---

## 9. HTTP (Controller + DTO + rutas)

**Rutas** — `Infrastructure/Http/routes.yaml`:

```yaml
product_health_check:
    path: /api/v1/products/health-check
    controller: App\Context\Product\Infrastructure\Http\Controller\HealthCheckController
    methods: ['GET']

product_create:
    path: /api/v1/products/create
    controller: App\Context\Product\Infrastructure\Http\Controller\ProductCreatorPutController
    methods: ['PUT']
```

- Prefijo siempre `/api/v1/{recurso-en-kebab-plural}/…` → `Product` → `products`, `OrderItem` → `order-items`, `Category` → `categories`.
- **Crear es `PUT`**, no `POST` (el cliente envía el UUID). El controlador se llama `{Entity}CreatorPutController`.

**Controller** — `final readonly`, `__invoke`, cero lógica:

```php
#[OA\Put(
    path: '/api/v1/products/create',
    summary: 'Create Product',
    tags: ['Products'],
    security: [['bearerAuth' => []]],
    responses: [
        new OA\Response(response: 201, description: 'Product created.'),
        new OA\Response(response: 400, description: 'Validation error.'),
    ],
)]
final readonly class ProductCreatorPutController
{
    public function __construct(private CreateProductCommandHandler $commandHandler) {}

    public function __invoke(CreateProductRequestDto $requestDto): Response
    {
        $command = new CreateProductCommand($requestDto->id, $requestDto->name);

        $this->commandHandler->__invoke($command);

        return new Response('', Response::HTTP_CREATED);
    }
}
```

**DTO** — `final readonly class Create{Entity}RequestDto implements RequestDto`, valida en el constructor
a partir del `Request` y lanza `App\Shared\Domain\Exception\InvalidArgumentException::createFromMessage(...)`.
El `RequestArgumentResolver` de `Shared` lo construye automáticamente.

---

## 10. Mapeo Doctrine (XML, nunca atributos)

Archivo `Infrastructure/Persistence/Doctrine/{Entity}.orm.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<doctrine-mapping xmlns="http://doctrine-project.org/schemas/orm/doctrine-mapping"
                  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
                  xsi:schemaLocation="http://doctrine-project.org/schemas/orm/doctrine-mapping
                  https://www.doctrine-project.org/schemas/orm/doctrine-mapping.xsd">

    <entity name="App\Context\Product\Domain\Product" table="product"
            repository-class="App\Context\Product\Infrastructure\Persistence\Doctrine\DoctrineProductRepository">
        <id name="id" type="uuid" column="id">
            <generator strategy="NONE"/>
        </id>
        <field name="isActive" column="is_active" type="boolean" />
        <field name="createdAt" column="created_at" type="datetime_immutable" />
        <field name="updatedAt" column="updated_at" type="datetime" nullable="true" />
        <field name="name" column="name" type="string" length="100" />
        <field name="unitPriceCents" column="unit_price_cents" type="integer" />
        <field name="categoryId" column="category_id" type="string" length="36" />
    </entity>

</doctrine-mapping>
```

- **Prohibidos** los atributos `#[ORM\Entity]` / anotaciones en las clases de dominio. El dominio no conoce Doctrine.
- `field name` en camelCase, `column` en snake_case.
- Los tres campos de auditoría van **siempre**, en ese orden, justo después del `<id>`.
- Tabla en snake_case del nombre de la entidad: `Product` → `product`, `OrderItem` → `order_item`.

---

## 11. Relaciones

| Cardinalidad | Cómo se dice en lenguaje claro | Qué se genera |
|---|---|---|
| **many-to-one** | «Varios Products tienen la misma Category» | Campo escalar `categoryId` (`string`, length 36) en `Product` + `<field>` en el XML |
| **one-to-many** | «Un Order tiene muchos OrderItems» | `Collection $orderItems` + `ArrayCollection` en el constructor + `addOrderItem()` / `removeOrderItem()` + `<one-to-many … mapped-by="order" />` |
| **one-to-one** | «Un User ↔ un Profile» | Campo escalar `profileId` (`?string`, nullable) |

Reglas:

- La **clave foránea se modela como UUID escalar**, no como asociación `<many-to-one>` de Doctrine. El aggregate guarda el `id` del otro aggregate, no una referencia al objeto. Eso mantiene los bounded contexts desacoplados.
- Nombre de la propiedad FK: `{entidadRelacionada}Id` en camelCase → `categoryId`, `orderId`. **Nunca** `categoryid`.
- `one-to-many` es el único caso donde sí aparece una asociación Doctrine y se importa la clase del otro contexto.
- Si un campo sugerido referencia un aggregate que ya existe en el proyecto (`categoryId`, `categorySlug`, `userId`), **no lo crees como string suelto**: conviértelo en relación.
- En el aggregate `Category` **no** sugieras `categoryId` ni `categorySlug` (auto-referencia sin sentido).

---

## 12. Tipos de datos del dominio

| Caso | Tipo correcto | Ejemplo | Error típico a evitar |
|---|---|---|---|
| Dinero, precios | `int` en unidades menores | `unitPriceCents`, `totalAmountCents` | `float $price` |
| Cantidades, stock, contadores | `int` | `stockQuantity`, `reorderLevel` | |
| Peso, medidas | `int` en unidad base | `weightGrams` | |
| Banderas | `bool` | `isPublished`, `isArchived` | |
| Ratios, porcentajes | `float` | `taxRate` | |
| Fechas de negocio | `datetime` | `publishedAt`, `expiresAt` | `createdAt` (ya existe) |
| Texto | `string` + longitud explícita | `sku` (32), `name` (100) | string sin longitud |

**Nunca `float` para dinero.** Es la regla que más se incumple.

Nombres: camelCase con mayúsculas internas (`unitPriceCents`, `isPublished`). Si recibes un nombre
aplanado tipo `categoryid`, `createdat`, `ispublished`, normalízalo a `categoryId`, `createdAt`, `isPublished`.

---

## 13. Inyección de dependencias

**`src/Context/Product/product.yaml`** (nombre = lowerCamel del contexto + `.yaml`):

```yaml
services:
    _defaults:
        autowire: true
        autoconfigure: true

    App\Context\Product\Infrastructure\Http\Controller\:
        public: true
        resource: './Infrastructure/Http/Controller/'
        tags: ['controller.service_arguments']

    App\Context\Product\:
        resource: './'
        exclude:
            - './Domain/Entity/'
            - './Infrastructure/Persistence/Entity/'
            - './Infrastructure/Http/Controller/'
            - './product.yaml'

    App\Context\Product\Application\UseCase\CreateProduct\CreateProductCommandHandler:
        tags:
            - { name: 'messenger.message_handler', bus: 'command.bus' }
```

Al crear un contexto hay que **parchear dos archivos raíz**:

1. `config/services.yaml` → añadir bajo `imports:`
   `- { resource: '../src/Context/Product/product.yaml' }`
2. `config/packages/doctrine.yaml` → añadir el mapping:

```yaml
            Product:
                is_bundle: false
                type: xml
                dir: '%kernel.project_dir%/src/Context/Product/Infrastructure/Persistence/Doctrine'
                prefix: 'App\Context\Product\Domain'
                alias: Product
```

El namespace en YAML se escribe `App\Context\Product\:` con **una sola** barra invertida final.
Un `App\Context\Product\\:` rompe el contenedor.

---

## 14. Lista de prohibiciones

Con el modo activo, **nunca**:

1. Poner atributos/anotaciones de Doctrine en clases de `Domain/`.
2. Prefijar getters con `get`.
3. Declarar `final` el aggregate.
4. Usar `float` para dinero.
5. Redeclarar `id`, `isActive`, `createdAt` o `updatedAt` como campos de usuario.
6. Meter lógica de negocio en controladores o en el `CommandHandler`.
7. Importar Symfony/Doctrine desde `Domain/`.
8. Modelar una FK entre contextos como asociación de objetos en vez de UUID escalar.
9. Usar `POST` para crear (es `PUT`).
10. Copiar dominio de negocio ajeno de otro proyecto. El scaffold y las plantillas solo definen la **forma** del patrón; el dominio lo genera el usuario.
11. Inventar campos de negocio que el usuario no pidió. Si faltan datos, pregunta.
12. Crear un contexto sin parchear `services.yaml` y `doctrine.yaml`.

---

## 15. Checklist antes de terminar

Recórrelo mentalmente y reporta sólo lo que **no** se cumple:

- [ ] `declare(strict_types=1);` en todos los `.php` nuevos.
- [ ] Aggregate extiende `AggregateRoot`, no es `final`, propiedades privadas.
- [ ] Constructor con escalares; `create()` con Value Objects.
- [ ] Getters sin `get`; nombre idéntico a la propiedad.
- [ ] `isActive`, `createdAt`, `updatedAt` presentes **exactamente una vez** cada uno.
- [ ] Un VO por cada `string` no nullable, con longitud validada.
- [ ] `{Entity}Id` extiende `Uuid`.
- [ ] Interface de repositorio en `Domain/`; implementación Doctrine `final` con `#[AsAlias(...)]`.
- [ ] Use case = carpeta con Command + Handler + Actor.
- [ ] Mapeo en `.orm.xml`, sin atributos en el dominio.
- [ ] `field` camelCase / `column` snake_case; tabla snake_case.
- [ ] FKs entre contextos como `string` length 36 con nombre `{otra}Id`.
- [ ] Rutas `/api/v1/{kebab-plural}/create` en `PUT` y `/health-check` en `GET`.
- [ ] `{context}.yaml` creado y **importado** desde `config/services.yaml`.
- [ ] Bloque de mapping añadido a `config/packages/doctrine.yaml`.
- [ ] Ningún `import` de Infrastructure dentro de Domain.
- [ ] Dinero en `int` de unidades menores.

---

## 16. Verificación real

Estas reglas existen porque su incumplimiento rompe el arranque de Symfony. Cuando el proyecto
esté levantado, la comprobación honesta es ejecutar:

```bash
make prepare        # composer install (requiere contenedores arrancados: make start)
make db-sync        # doctrine:schema-update --force
make ci             # php-cs-fixer + phpstan + phpunit
```

Si `composer install` falla con `Cannot redeclare …::$createdAt`, es la sección 4.
Si falla con un error de contenedor sobre namespaces, es la última nota de la sección 13.
