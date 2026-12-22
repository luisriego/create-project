import type { EntityConfig, EntityField, EntityRelation } from './types.js';
import { isReservedAuditField } from './entity-audit-fields.js';
import { toCamelCase, toKebabPlural, toPascalCase } from './naming.js';

export interface ValueObjectSpec {
  className: string;
  propertyName: string;
  maxLength: number;
}

export interface CollectionRelationSpec {
  relatedEntity: string;
  relatedContext: string;
  propertyName: string;
  fqcn: string;
  addMethod: string;
  removeMethod: string;
  mappedBy: string;
}

export interface ScalarPropertySpec {
  name: string;
  phpType: string;
  default: string;
  ormType: string;
  ormNullable: boolean;
  ormLength?: number;
}

export interface CommandFieldSpec {
  name: string;
  /** Tipo base sin `?`, usado para elegir la validación del DTO. */
  phpType: string;
  /** Tipo tal cual se declara en el Command, conservando el `?`. */
  declaredType: string;
  getterReturn: string;
  nullable: boolean;
}

/**
 * Propiedad de negocio del aggregate: la unidad de la que se derivan constructor,
 * factoría `create()`, Creator, Command y DTO.
 */
export interface BusinessPropertySpec {
  name: string;
  phpType: string;
  nullable: boolean;
  /** Presente sólo si la propiedad viaja envuelta en un Value Object. */
  voClass?: string;
}

export interface DtoValidationLine {
  name: string;
  phpType: string;
  required: boolean;
  validation: string;
}

export interface EntityTemplateContext extends EntityConfig {
  namespace: string;
  doctrineRepositoryClass: string;
  camelEntityName: string;
  contextYamlFile: string;
  apiResourcePath: string;
  apiTag: string;
  tableName: string;
  routeCreatePath: string;
  routeHealthPath: string;
  valueObjects: ValueObjectSpec[];
  scalarProperties: ScalarPropertySpec[];
  fkProperties: ScalarPropertySpec[];
  collectionRelations: CollectionRelationSpec[];
  constructorBodyLines: string[];
  constructorSignature: string;
  createFactoryParams: string;
  createFactoryArgs: string;
  creatorForwardArgs: string;
  creatorValueObjectClasses: string[];
  getterMethods: string;
  collectionMethods: string;
  commandFields: CommandFieldSpec[];
  creatorInvokeArgs: string;
  dtoValidations: DtoValidationLine[];
  ormFieldLines: string[];
  usesCollections: boolean;
}

function contextYamlFileName(contextName: string): string {
  return `${contextName.charAt(0).toLowerCase()}${contextName.slice(1)}.yaml`;
}

function tableName(entityName: string): string {
  return entityName.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
}

function phpType(field: EntityField): string {
  const base = {
    string: 'string',
    int: 'int',
    float: 'float',
    bool: 'bool',
    datetime: 'DateTimeImmutable',
  }[field.type];

  return field.nullable ? `?${base}` : base;
}

function ormType(field: EntityField): string {
  return {
    string: 'string',
    int: 'integer',
    float: 'float',
    bool: 'boolean',
    datetime: 'datetime_immutable',
  }[field.type];
}

function stringMaxLength(field: EntityField): number {
  return field.length ?? 255;
}

function defaultForType(phpType: string): string {
  if (phpType === 'bool' || phpType === '?bool') {
    return 'false';
  }
  if (phpType.startsWith('?')) {
    return 'null';
  }
  if (phpType === 'DateTimeImmutable') {
    return 'new DateTimeImmutable()';
  }
  if (phpType === 'int') {
    return '0';
  }
  if (phpType === 'float') {
    return '0.0';
  }
  return "''";
}

function voClassName(entityName: string, fieldName: string): string {
  if (fieldName === 'id') {
    return `${entityName}Id`;
  }

  return `${entityName}${toPascalCase(fieldName)}`;
}

function collectionPropertyName(relatedEntity: string): string {
  return `${toCamelCase(relatedEntity)}s`;
}

function buildOrmFieldLines(
  scalarFieldsForOrm: ScalarPropertySpec[],
  fkProperties: ScalarPropertySpec[],
  collectionRelations: CollectionRelationSpec[],
): string[] {
  const lines: string[] = [
    '        <id name="id" type="uuid" column="id">',
    '            <generator strategy="NONE"/>',
    '        </id>',
    '        <field name="isActive" column="is_active" type="boolean" />',
    '        <field name="createdAt" column="created_at" type="datetime_immutable" />',
    '        <field name="updatedAt" column="updated_at" type="datetime" nullable="true" />',
  ];

  for (const prop of scalarFieldsForOrm) {
    const nullable = prop.ormNullable ? ' nullable="true"' : '';
    const length = prop.ormLength ? ` length="${prop.ormLength}"` : '';
    lines.push(
      `        <field name="${prop.name}" column="${prop.name.replace(/([A-Z])/g, '_$1').toLowerCase()}" type="${prop.ormType}"${length}${nullable} />`,
    );
  }

  for (const prop of fkProperties) {
    const nullable = prop.ormNullable ? ' nullable="true"' : '';
    lines.push(
      `        <field name="${prop.name}" column="${prop.name.replace(/([A-Z])/g, '_$1').toLowerCase()}" type="string" length="36"${nullable} />`,
    );
  }

  for (const relation of collectionRelations) {
    lines.push(
      `        <one-to-many field="${relation.propertyName}" target-entity="${relation.fqcn}" mapped-by="${relation.mappedBy}" />`,
    );
  }

  return lines;
}

export function buildEntityTemplateContext(config: EntityConfig): EntityTemplateContext {
  const namespace = `App\\Context\\${config.contextName}\\Domain`;
  const doctrineRepositoryClass = `App\\Context\\${config.contextName}\\Infrastructure\\Persistence\\Doctrine\\Doctrine${config.entityName}Repository`;
  const apiResourcePath = toKebabPlural(config.entityName);
  const stringFields = config.fields.filter(
    (field) =>
      field.type === 'string' && field.name !== 'id' && !isReservedAuditField(field),
  );
  const stringVoFields = stringFields.filter((field) => !field.nullable);
  const nullableStringFields = stringFields.filter((field) => field.nullable);

  const valueObjects = stringVoFields.map((field) => ({
    className: voClassName(config.entityName, field.name),
    propertyName: field.name,
    maxLength: stringMaxLength(field),
  }));

  const scalarFields = config.fields.filter(
    (field) => field.name !== 'id' && field.type !== 'string' && !isReservedAuditField(field),
  );
  const scalarProperties: ScalarPropertySpec[] = [
    ...nullableStringFields.map((field) => ({
      name: field.name,
      phpType: '?string',
      default: 'null',
      ormType: 'string',
      ormNullable: true,
      ormLength: stringMaxLength(field),
    })),
    ...scalarFields.map((field) => {
      const spec: ScalarPropertySpec = {
        name: field.name,
        phpType: phpType(field),
        default: defaultForType(phpType(field)),
        ormType: ormType(field),
        ormNullable: field.nullable,
      };
      if (field.type === 'string') {
        spec.ormLength = stringMaxLength(field);
      }
      return spec;
    }),
  ];

  scalarProperties.push(
    { name: 'isActive', phpType: '?bool', default: 'false', ormType: 'boolean', ormNullable: false },
    {
      name: 'createdAt',
      phpType: '?DateTimeImmutable',
      default: 'new DateTimeImmutable()',
      ormType: 'datetime_immutable',
      ormNullable: false,
    },
    { name: 'updatedAt', phpType: '?DateTime', default: 'null', ormType: 'datetime', ormNullable: true },
  );

  const fkProperties: ScalarPropertySpec[] = config.relations
    .filter((relation) => relation.type === 'many-to-one' || relation.type === 'one-to-one')
    .map((relation) => ({
      name: relation.propertyName,
      phpType: relation.type === 'one-to-one' ? '?string' : 'string',
      default: relation.type === 'one-to-one' ? 'null' : "''",
      ormType: 'string',
      ormNullable: relation.type === 'one-to-one',
    }));

  const collectionRelations: CollectionRelationSpec[] = config.relations
    .filter((relation) => relation.type === 'one-to-many')
    .map((relation) => {
      const propertyName = relation.propertyName || collectionPropertyName(relation.relatedEntity);
      return {
        relatedEntity: relation.relatedEntity,
        relatedContext: relation.relatedContext,
        propertyName,
        fqcn: `App\\Context\\${relation.relatedContext}\\Domain\\${relation.relatedEntity}`,
        addMethod: `add${relation.relatedEntity}`,
        removeMethod: `remove${relation.relatedEntity}`,
        mappedBy: toCamelCase(config.contextName),
      };
    });

  // Lista canónica de propiedades de negocio. Todo el cableado Command → Handler →
  // Creator → create() → constructor se deriva de aquí, para que ningún campo que
  // entre por la API se pierda por el camino.
  const businessProperties: BusinessPropertySpec[] = [
    {
      name: 'id',
      phpType: 'string',
      nullable: false,
      voClass: voClassName(config.entityName, 'id'),
    },
    ...stringVoFields.map((field) => ({
      name: field.name,
      phpType: 'string',
      nullable: false,
      voClass: voClassName(config.entityName, field.name),
    })),
    ...nullableStringFields.map((field) => ({
      name: field.name,
      phpType: '?string',
      nullable: true,
    })),
    ...scalarFields.map((field) => ({
      name: field.name,
      phpType: phpType(field),
      nullable: Boolean(field.nullable),
    })),
    ...fkProperties.map((prop) => ({
      name: prop.name,
      phpType: prop.phpType,
      nullable: prop.phpType.startsWith('?'),
    })),
  ];

  const constructorSignature = businessProperties
    .map((prop) => `${prop.phpType} $${prop.name}`)
    .join(', ');

  const createFactoryParams = businessProperties
    .map((prop) => `${prop.voClass ?? prop.phpType} $${prop.name}`)
    .join(', ');

  const createFactoryArgs = businessProperties
    .map((prop) => (prop.voClass ? `$${prop.name}->value()` : `$${prop.name}`))
    .join(', ');

  const creatorForwardArgs = businessProperties.map((prop) => `$${prop.name}`).join(', ');

  const creatorValueObjectClasses = businessProperties
    .filter((prop): prop is BusinessPropertySpec & { voClass: string } => Boolean(prop.voClass))
    .map((prop) => prop.voClass);

  const constructorBodyLines = [
    ...businessProperties.map((prop) => `$this->${prop.name} = $${prop.name}`),
    '$this->isActive = false',
    '$this->createdAt = new DateTimeImmutable()',
    ...collectionRelations.map(
      (relation) => `$this->${relation.propertyName} = new ArrayCollection()`,
    ),
  ];

  const allProperties = [
    { name: 'id', phpType: 'string' },
    ...stringVoFields.map((field) => ({ name: field.name, phpType: 'string' })),
    ...scalarProperties,
    ...fkProperties,
    ...collectionRelations.map((relation) => ({
      name: relation.propertyName,
      phpType: 'Collection',
    })),
  ];

  const getterMethods = allProperties
    .map((prop) => {
      const returnType = prop.phpType === 'Collection' ? 'Collection' : prop.phpType;
      return `    public function ${prop.name}(): ${returnType}
    {
        return $this->${prop.name};
    }`;
    })
    .join('\n\n');

  const collectionMethods = collectionRelations
    .map(
      (relation) => `    public function ${relation.addMethod}(${relation.relatedEntity} $${toCamelCase(relation.relatedEntity)}): void
    {
        if (!$this->${relation.propertyName}->contains($${toCamelCase(relation.relatedEntity)})) {
            $this->${relation.propertyName}[] = $${toCamelCase(relation.relatedEntity)};
        }
    }

    public function ${relation.removeMethod}(${relation.relatedEntity} $${toCamelCase(relation.relatedEntity)}): void
    {
        $this->${relation.propertyName}->removeElement($${toCamelCase(relation.relatedEntity)});
    }`,
    )
    .join('\n\n');

  const commandFields: CommandFieldSpec[] = businessProperties.map((prop) => ({
    name: prop.name,
    phpType: prop.phpType.replace('?', ''),
    declaredType: prop.phpType,
    getterReturn: prop.phpType,
    nullable: prop.nullable,
  }));

  const creatorInvokeArgs = businessProperties
    .map((prop) =>
      prop.voClass ? `new ${prop.voClass}($command->${prop.name}())` : `$command->${prop.name}()`,
    )
    .join(',\n            ');

  const dtoValidations: DtoValidationLine[] = commandFields.map((field) => {
    // Un campo opcional ausente vale null; sólo se valida cuando viene con contenido.
    if (field.nullable) {
      const cast = field.phpType === 'string' ? '(string) ' : `(${field.phpType}) `;
      return {
        name: field.name,
        phpType: field.phpType,
        required: false,
        validation: `$this->${field.name} = null === $${field.name} || '' === $${field.name}
            ? null
            : ${cast}$${field.name};`,
      };
    }
    if (field.name === 'id' || field.phpType === 'string') {
      return {
        name: field.name,
        phpType: 'string',
        required: true,
        validation: `if (!is_string($${field.name}) || $${field.name} === '') {
            throw InvalidArgumentException::createFromMessage('Missing or invalid "${field.name}".');
        }
        $this->${field.name} = $${field.name};`,
      };
    }
    if (field.phpType === 'int') {
      return {
        name: field.name,
        phpType: 'int',
        required: true,
        validation: `if (filter_var($${field.name}, FILTER_VALIDATE_INT) === false) {
            throw InvalidArgumentException::createFromMessage('Field "${field.name}" must be an integer.');
        }
        $this->${field.name} = (int) $${field.name};`,
      };
    }
    if (field.phpType === 'float') {
      return {
        name: field.name,
        phpType: 'float',
        required: true,
        validation: `if (!is_numeric($${field.name})) {
            throw InvalidArgumentException::createFromMessage('Field "${field.name}" must be numeric.');
        }
        $this->${field.name} = (float) $${field.name};`,
      };
    }
    if (field.phpType === 'bool') {
      return {
        name: field.name,
        phpType: 'bool',
        required: true,
        validation: `$this->${field.name} = filter_var($${field.name}, FILTER_VALIDATE_BOOLEAN);`,
      };
    }
    return {
      name: field.name,
      phpType: 'string',
      required: true,
      validation: `$this->${field.name} = (string) $${field.name};`,
    };
  });

  const ormFieldLines = buildOrmFieldLines(
    [
      ...stringVoFields.map((field) => ({
        name: field.name,
        phpType: 'string',
        default: "''",
        ormType: 'string',
        ormNullable: false,
        ormLength: stringMaxLength(field),
      })),
      ...scalarProperties.filter((p) => !['isActive', 'createdAt', 'updatedAt'].includes(p.name)),
    ],
    fkProperties,
    collectionRelations,
  );

  return {
    ...config,
    namespace,
    doctrineRepositoryClass,
    camelEntityName: toCamelCase(config.entityName),
    contextYamlFile: contextYamlFileName(config.contextName),
    apiResourcePath,
    apiTag: config.contextName.endsWith('s') ? config.contextName : `${config.contextName}s`,
    tableName: tableName(config.entityName),
    routeCreatePath: `/api/v1/${apiResourcePath}/create`,
    routeHealthPath: `/api/v1/${apiResourcePath}/health-check`,
    valueObjects,
    scalarProperties,
    fkProperties,
    collectionRelations,
    constructorBodyLines,
    constructorSignature,
    createFactoryParams,
    createFactoryArgs,
    creatorForwardArgs,
    creatorValueObjectClasses,
    getterMethods,
    collectionMethods,
    commandFields,
    creatorInvokeArgs,
    dtoValidations,
    ormFieldLines,
    usesCollections: collectionRelations.length > 0,
  };
}
