import { suggestionToField, type FieldSuggestion } from './entity-suggestions.js';
import type { EntityField } from './types.js';

export type SuggestionMode = 'accept-all' | 'review' | 'discard';
export type ReviewAction = 'accept' | 'edit' | 'skip';

export const DEFAULT_ID_FIELD: EntityField = { name: 'id', type: 'string', nullable: false };

export function buildFieldsFromSuggestions(suggestions: FieldSuggestion[]): EntityField[] {
  return [DEFAULT_ID_FIELD, ...suggestions.map((item) => suggestionToField(item))];
}

export type ResolveSuggestionModeResult =
  | { mode: 'accept-all'; fields: EntityField[] }
  | { mode: 'review'; fields: EntityField[] }
  | { mode: 'discard'; fields: EntityField[]; manual: true };

export function resolveFieldsForSuggestionMode(
  mode: SuggestionMode,
  suggestions: FieldSuggestion[],
  reviewedFields?: EntityField[],
): ResolveSuggestionModeResult {
  switch (mode) {
    case 'accept-all':
      return { mode: 'accept-all', fields: buildFieldsFromSuggestions(suggestions) };
    case 'discard':
      return { mode: 'discard', fields: [DEFAULT_ID_FIELD], manual: true };
    case 'review':
      return {
        mode: 'review',
        fields: reviewedFields ?? applyReviewActions(suggestions, suggestions.map(() => 'accept')),
      };
  }
}

export function applyReviewActions(
  suggestions: FieldSuggestion[],
  actions: ReviewAction[],
  editedByIndex: Record<number, EntityField> = {},
): EntityField[] {
  const fields: EntityField[] = [DEFAULT_ID_FIELD];
  const defined = new Set(['id']);

  for (let index = 0; index < suggestions.length; index += 1) {
    const suggestion = suggestions[index];
    const action = actions[index] ?? 'skip';
    if (!suggestion || action === 'skip') {
      continue;
    }

    const field =
      action === 'edit'
        ? editedByIndex[index]
        : action === 'accept'
          ? suggestionToField(suggestion)
          : undefined;

    if (!field || defined.has(field.name)) {
      continue;
    }

    defined.add(field.name);
    fields.push(field);
  }

  return fields;
}
