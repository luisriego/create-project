import path from 'node:path';
import os from 'node:os';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildEntityTemplateContext } from './entity-context.js';
import { generateEntity } from './entity-generator.js';
import { discoverExistingEntities } from './project-detector.js';
import type { EntityConfig } from './types.js';

describe('generateEntity (contexto hexagonal)', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-entity-'));
    await fs.writeJson(path.join(tempDir, 'composer.json'), {
      autoload: { 'psr-4': { 'App\\': 'src/' } },
    });
    await fs.ensureDir(path.join(tempDir, 'src', 'Shared', 'Domain'));
    await fs.ensureDir(path.join(tempDir, 'config', 'packages'));
    await fs.writeFile(
      path.join(tempDir, 'config', 'services.yaml'),
      `services:
  App\\:
    resource: '../src/'
`,
    );
    await fs.writeFile(
      path.join(tempDir, 'config', 'packages', 'doctrine.yaml'),
      `doctrine:
  orm:
    mappings:
      Shared:
        alias: Shared

when@prod:
  doctrine:
    orm:
      auto_generate_proxy_classes: false
`,
    );
    await fs.ensureDir(path.join(tempDir, 'src', 'Context', 'User', 'Domain'));
    await fs.writeFile(path.join(tempDir, 'src', 'Context', 'User', 'Domain', 'User.php'), '<?php');
  });

  afterEach(async () => {
    await fs.remove(tempDir);
  });

  it('genera contexto completo con Doctrine, YAML y Create use case', async () => {
    const config: EntityConfig = {
      projectRoot: tempDir,
      entityName: 'Account',
      contextName: 'Account',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'name', type: 'string', nullable: false },
      ],
      relations: [
        {
          relatedEntity: 'Expense',
          relatedContext: 'Expense',
          type: 'one-to-many',
          propertyName: 'expenses',
        },
      ],
    };

    await generateEntity(config);

    const aggregate = await fs.readFile(
      path.join(tempDir, 'src/Context/Account/Domain/Account.php'),
      'utf8',
    );

    expect(aggregate).toContain('extends AggregateRoot');
    expect(aggregate).toContain('private Collection $expenses');
    expect(aggregate).toContain('addExpense(Expense $expense)');

    expect(await fs.pathExists(path.join(tempDir, 'src/Context/Account/Domain/AccountId.php'))).toBe(true);
    expect(await fs.pathExists(path.join(tempDir, 'src/Context/Account/Domain/AccountName.php'))).toBe(true);
    expect(await fs.pathExists(path.join(tempDir, 'src/Context/Account/Domain/AccountRepository.php'))).toBe(true);
    expect(
      await fs.pathExists(
        path.join(
          tempDir,
          'src/Context/Account/Infrastructure/Persistence/Doctrine/DoctrineAccountRepository.php',
        ),
      ),
    ).toBe(true);
    expect(
      await fs.pathExists(
        path.join(tempDir, 'src/Context/Account/Infrastructure/Persistence/Doctrine/Account.orm.xml'),
      ),
    ).toBe(true);
    expect(await fs.pathExists(path.join(tempDir, 'src/Context/Account/account.yaml'))).toBe(true);
    expect(await fs.pathExists(path.join(tempDir, 'src/Context/Account/Infrastructure/Http/routes.yaml'))).toBe(
      true,
    );

    const doctrineRepo = await fs.readFile(
      path.join(
        tempDir,
        'src/Context/Account/Infrastructure/Persistence/Doctrine/DoctrineAccountRepository.php',
      ),
      'utf8',
    );
    expect(doctrineRepo).toContain('#[AsAlias(AccountRepository::class)]');

    const services = await fs.readFile(path.join(tempDir, 'config/services.yaml'), 'utf8');
    expect(services).toContain("resource: '../src/Context/Account/account.yaml'");

    const doctrine = await fs.readFile(path.join(tempDir, 'config/packages/doctrine.yaml'), 'utf8');
    expect(doctrine).toContain('alias: Account');
  });

  it('genera FK many-to-one Product → Category como categoryId en aggregate, ORM y Create', async () => {
    const config: EntityConfig = {
      projectRoot: tempDir,
      entityName: 'Product',
      contextName: 'Product',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'name', type: 'string', nullable: false, length: 100 },
        { name: 'sku', type: 'string', nullable: false, length: 32 },
      ],
      relations: [
        {
          relatedEntity: 'Category',
          relatedContext: 'Category',
          type: 'many-to-one',
          propertyName: 'categoryId',
        },
      ],
    };

    await generateEntity(config);

    const aggregate = await fs.readFile(
      path.join(tempDir, 'src/Context/Product/Domain/Product.php'),
      'utf8',
    );

    expect(aggregate).toContain('private string $categoryId = \'\';');
    expect(aggregate).toContain('public function categoryId(): string');
    expect(aggregate).not.toContain('use App\\Context\\Category\\Domain\\Category');

    expect(await fs.pathExists(path.join(tempDir, 'src/Context/Product/Domain/ProductCategoryId.php'))).toBe(
      false,
    );

    const orm = await fs.readFile(
      path.join(tempDir, 'src/Context/Product/Infrastructure/Persistence/Doctrine/Product.orm.xml'),
      'utf8',
    );
    expect(orm).toContain('<field name="categoryId" column="category_id" type="string" length="36" />');
    expect(orm).not.toContain('many-to-one');
    expect(orm).not.toContain('target-entity="App\\Context\\Category\\Domain\\Category"');

    const command = await fs.readFile(
      path.join(
        tempDir,
        'src/Context/Product/Application/UseCase/CreateProduct/CreateProductCommand.php',
      ),
      'utf8',
    );
    expect(command).toContain('private string $categoryId');
    expect(command).toContain('public function categoryId(): string');

    const dto = await fs.readFile(
      path.join(tempDir, 'src/Context/Product/Infrastructure/Http/Dto/CreateProductRequestDto.php'),
      'utf8',
    );
    expect(dto).toContain('$categoryId = $request->request->get(\'categoryId\')');
    expect(dto).toContain('Missing or invalid "categoryId"');
  });

  it('genera PHP válido sin escapar -> como &gt;', async () => {
    const config: EntityConfig = {
      projectRoot: tempDir,
      entityName: 'Product',
      contextName: 'Product',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'name', type: 'string', nullable: false, length: 100 },
        { name: 'sku', type: 'string', nullable: false, length: 32 },
      ],
      relations: [],
    };

    await generateEntity(config);

    const aggregate = await fs.readFile(
      path.join(tempDir, 'src/Context/Product/Domain/Product.php'),
      'utf8',
    );

    expect(aggregate).toContain('$this->id');
    expect(aggregate).not.toContain('&gt;');

    const orm = await fs.readFile(
      path.join(tempDir, 'src/Context/Product/Infrastructure/Persistence/Doctrine/Product.orm.xml'),
      'utf8',
    );
    expect(orm).toContain('<field name="name"');
    expect(orm).not.toContain('&lt;field');
  });

  it('genera product.yaml con namespace PSR-4 válido', async () => {
    await generateEntity({
      projectRoot: tempDir,
      entityName: 'Widget',
      contextName: 'Widget',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'code', type: 'string', nullable: false, length: 20 },
      ],
      relations: [],
    });

    const yaml = await fs.readFile(path.join(tempDir, 'src/Context/Widget/widget.yaml'), 'utf8');
    expect(yaml).toContain('App\\Context\\Widget\\:');
    expect(yaml).not.toContain('App\\Context\\Widget\\\\:');
  });

  it('declara propiedades string VO y evita new en defaults de propiedad', async () => {
    await generateEntity({
      projectRoot: tempDir,
      entityName: 'Item',
      contextName: 'Item',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'label', type: 'string', nullable: false, length: 50 },
      ],
      relations: [],
    });

    const aggregate = await fs.readFile(
      path.join(tempDir, 'src/Context/Item/Domain/Item.php'),
      'utf8',
    );
    expect(aggregate).toContain('private string $label;');
    expect(aggregate).not.toMatch(/^\s*private.*=\s*new DateTimeImmutable/m);
  });

  it('no duplica isActive, createdAt ni updatedAt aunque vengan en fields', async () => {
    await generateEntity({
      projectRoot: tempDir,
      entityName: 'Item',
      contextName: 'Item',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'label', type: 'string', nullable: false, length: 50 },
        { name: 'createdAt', type: 'datetime', nullable: false },
        { name: 'updatedAt', type: 'datetime', nullable: true },
        { name: 'isActive', type: 'bool', nullable: false },
      ],
      relations: [],
    });

    const aggregate = await fs.readFile(
      path.join(tempDir, 'src/Context/Item/Domain/Item.php'),
      'utf8',
    );

    expect(aggregate.match(/private .* \$createdAt/g)?.length).toBe(1);
    expect(aggregate.match(/public function createdAt\(\)/g)?.length).toBe(1);
    expect(aggregate.match(/private .* \$updatedAt/g)?.length).toBe(1);
    expect(aggregate.match(/private .* \$isActive/g)?.length).toBe(1);
  });

  it('descubre aggregates en src/Context', async () => {
    const entities = await discoverExistingEntities(tempDir);
    expect(entities).toEqual([{ contextName: 'User', entityName: 'User' }]);
  });

  it('cablea todos los campos desde el Command hasta el constructor del aggregate', async () => {
    const config: EntityConfig = {
      projectRoot: tempDir,
      entityName: 'Product',
      contextName: 'Product',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'name', type: 'string', nullable: false, length: 100 },
        { name: 'manufacturerSku', type: 'string', nullable: true, length: 64 },
        { name: 'unitPriceCents', type: 'int', nullable: false },
        { name: 'isPublished', type: 'bool', nullable: false },
      ],
      relations: [
        {
          relatedEntity: 'Category',
          relatedContext: 'Category',
          type: 'many-to-one',
          propertyName: 'categoryId',
        },
      ],
    };

    await generateEntity(config);

    const useCaseDir = path.join(tempDir, 'src/Context/Product/Application/UseCase/CreateProduct');

    const aggregate = await fs.readFile(
      path.join(tempDir, 'src/Context/Product/Domain/Product.php'),
      'utf8',
    );

    // Ningún campo aceptado por la API puede quedarse fuera del constructor.
    expect(aggregate).toContain(
      'public function __construct(string $id, string $name, ?string $manufacturerSku, int $unitPriceCents, bool $isPublished, string $categoryId)',
    );
    expect(aggregate).toContain('$this->unitPriceCents = $unitPriceCents;');
    expect(aggregate).toContain('$this->categoryId = $categoryId;');
    expect(aggregate).not.toContain('$this->unitPriceCents = 0;');

    // create() recibe VOs para los strings y escalares para el resto.
    expect(aggregate).toContain(
      'public static function create(ProductId $id, ProductName $name, ?string $manufacturerSku, int $unitPriceCents, bool $isPublished, string $categoryId): self',
    );
    expect(aggregate).toContain(
      'return new self($id->value(), $name->value(), $manufacturerSku, $unitPriceCents, $isPublished, $categoryId);',
    );

    const creator = await fs.readFile(path.join(useCaseDir, 'ProductCreator.php'), 'utf8');

    // El Creator reenvía los VOs tal cual; desenvolverlos aquí sería un TypeError.
    expect(creator).toContain(
      'Product::create($id, $name, $manufacturerSku, $unitPriceCents, $isPublished, $categoryId)',
    );
    expect(creator).toContain('use App\\Context\\Product\\Domain\\ProductId;');
    expect(creator).not.toContain('Product::create($id->value()');

    const handler = await fs.readFile(path.join(useCaseDir, 'CreateProductCommandHandler.php'), 'utf8');

    expect(handler).toContain('use App\\Context\\Product\\Domain\\ProductId;');
    expect(handler).toContain('use App\\Context\\Product\\Domain\\ProductName;');
    expect(handler).toContain('new ProductId($command->id())');
    expect(handler).toContain('$command->unitPriceCents()');
    expect(handler).toContain('$command->categoryId()');

    const command = await fs.readFile(path.join(useCaseDir, 'CreateProductCommand.php'), 'utf8');
    expect(command).toContain('private ?string $manufacturerSku');
    expect(command).toContain('private int $unitPriceCents');
  });

  it('apunta repository-class a la implementación Doctrine, no a la interface del Domain', async () => {
    await generateEntity({
      projectRoot: tempDir,
      entityName: 'Product',
      contextName: 'Product',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'name', type: 'string', nullable: false, length: 100 },
      ],
      relations: [],
    });

    const orm = await fs.readFile(
      path.join(tempDir, 'src/Context/Product/Infrastructure/Persistence/Doctrine/Product.orm.xml'),
      'utf8',
    );

    expect(orm).toContain(
      'repository-class="App\\Context\\Product\\Infrastructure\\Persistence\\Doctrine\\DoctrineProductRepository"',
    );
    expect(orm).not.toContain('repository-class="App\\Context\\Product\\Domain\\ProductRepository"');
  });

  it('excluye del contenedor la ruta real del Domain y usa la excepción compartida en los VO', async () => {
    await generateEntity({
      projectRoot: tempDir,
      entityName: 'Product',
      contextName: 'Product',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'name', type: 'string', nullable: false, length: 100 },
      ],
      relations: [],
    });

    const yaml = await fs.readFile(path.join(tempDir, 'src/Context/Product/product.yaml'), 'utf8');
    expect(yaml).toContain("- './Domain/'");
    expect(yaml).not.toContain("- './Domain/Entity/'");

    const vo = await fs.readFile(path.join(tempDir, 'src/Context/Product/Domain/ProductName.php'), 'utf8');
    expect(vo).toContain('use App\\Shared\\Domain\\Exception\\InvalidArgumentException;');
    expect(vo).not.toContain('use InvalidArgumentException;');
    expect(vo).not.toContain("sprintf('The name must not be empty.')");
  });
});

describe('buildEntityTemplateContext', () => {
  it('usa rutas API versionadas', () => {
    const context = buildEntityTemplateContext({
      projectRoot: '/tmp',
      entityName: 'Invoice',
      contextName: 'Invoice',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'total', type: 'float', nullable: false },
      ],
      relations: [],
    });

    expect(context.namespace).toBe('App\\Context\\Invoice\\Domain');
    expect(context.routeCreatePath).toBe('/api/v1/invoices/create');
    expect(context.contextYamlFile).toBe('invoice.yaml');
  });

  it('propaga la longitud máxima de campos string al ORM y value objects', () => {
    const context = buildEntityTemplateContext({
      projectRoot: '/tmp',
      entityName: 'Product',
      contextName: 'Product',
      fields: [
        { name: 'id', type: 'string', nullable: false },
        { name: 'name', type: 'string', nullable: false, length: 100 },
        { name: 'sku', type: 'string', nullable: false, length: 32 },
        { name: 'notes', type: 'string', nullable: true, length: 500 },
      ],
      relations: [],
    });

    expect(context.valueObjects).toEqual([
      { className: 'ProductName', propertyName: 'name', maxLength: 100 },
      { className: 'ProductSku', propertyName: 'sku', maxLength: 32 },
    ]);
    expect(context.ormFieldLines.some((line) => line.includes('name') && line.includes('length="100"'))).toBe(
      true,
    );
    expect(context.ormFieldLines.some((line) => line.includes('sku') && line.includes('length="32"'))).toBe(true);
    expect(context.ormFieldLines.some((line) => line.includes('notes') && line.includes('length="500"'))).toBe(
      true,
    );
  });
});
