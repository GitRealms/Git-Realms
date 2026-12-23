import { escapeHTML as e } from '../domain/model.ts';
import { markerDefinitions, markerFields, trapDetails } from '../features/maps/entities.ts';
import type { Marker, MarkerKind } from '../domain/types.ts';

const options = (values: [string, string][], selected: string) =>
  [...values]
    .sort((a, b) => a[1].localeCompare(b[1], 'it', { sensitivity: 'base' }))
    .map(
      ([value, label]) =>
        `<option value="${value}" ${value === selected ? 'selected' : ''}>${e(label)}</option>`,
    )
    .join('');
const memo = (label: string, name: string, value: string) =>
  `<label class="form-field">${label}<textarea name="${name}" rows="2">${e(value)}</textarea></label>`;
function detailFields(kind: MarkerKind, details: Marker['details']) {
  const values = details as unknown as Record<string, unknown>;
  const fields = markerFields(kind)
    .map((field) => {
      const name = 'markerDetail-' + field.key,
        value = values[field.key];
      if (field.control === 'memo') return memo(field.label, name, String(value || ''));
      if (field.control === 'select')
        return `<label class="form-field">${field.label}<select name="${name}">${options(field.options || [], String(value))}</select></label>`;
      return `<label class="form-field checkbox"><input type="checkbox" name="${name}" ${value ? 'checked' : ''}>${field.label}</label>`;
    })
    .join('');
  return (
    fields +
    (kind === 'trap'
      ? '<p class="file-warning">Si condividono solo simbolo, stato e area, nelle zone esplorate. Nome, CD, effetti e note restano privati. Lo stato non cambia la visibilità automaticamente.</p><p class="source-description">L’area della trappola è un poligono. Puoi ridisegnarla dalla mappa dopo il salvataggio.</p>'
      : '')
  );
}
export function markerEditorHTML(marker: Marker) {
  return `<label class="form-field">Nome<input name="name" value="${e(marker.name || '')}" required maxlength="100"></label><label class="form-field">Tipo<select name="kind">${options(
    Object.entries(markerDefinitions)
      .filter(([kind]) => (marker.kind === 'trap' ? kind === 'trap' : kind !== 'trap'))
      .map(([k, v]) => [k, v.label]),
    marker.kind || 'trap',
  )}</select></label><div id="marker-detail-fields">${detailFields(marker.kind || 'trap', marker.kind === 'trap' ? trapDetails(marker) : marker.details || markerDefinitions[marker.kind || 'trap'].defaults())}</div>${memo('Note del Master', 'notes', marker.notes || '')}<p class="file-warning">Note e NPC restano riservati al Master.</p>`;
}
/** Reads only registered fields; adding a private marker variant needs no app-level save branch. */
export function mountMarkerEditor(form: HTMLFormElement, marker: Marker) {
  let kind: MarkerKind = marker.kind || 'trap';
  const drafts = new Map<MarkerKind, Marker['details']>();
  drafts.set(kind, marker.details || markerDefinitions[kind].defaults());
  const read = () => {
    const data = new FormData(form);
    const details = {
      ...markerDefinitions[kind].defaults(),
      ...drafts.get(kind),
    } as unknown as Record<string, unknown>;
    for (const field of markerFields(kind))
      details[field.key] =
        field.control === 'checkbox'
          ? data.has('markerDetail-' + field.key)
          : String(data.get('markerDetail-' + field.key) || '').trim();
    drafts.set(kind, details as Marker['details']);
    return details as Marker['details'];
  };
  form.querySelector<HTMLSelectElement>('[name=kind]')!.addEventListener('change', (event) => {
    read();
    kind = (event.target as HTMLSelectElement).value as MarkerKind;
    form.querySelector('#marker-detail-fields')!.innerHTML = detailFields(
      kind,
      drafts.get(kind) || markerDefinitions[kind].defaults(),
    );
  });
  return read;
}
