import ICAL from "ical.js";
import { tzlib_get_ical_block } from "timezones-ical-library";

const UTC = "UTC";

function definitionOf(id: string): ICAL.Component | undefined {
  const [block] = tzlib_get_ical_block(id);
  return block ? new ICAL.Component(ICAL.parse(block)) : undefined;
}

export const isKnownZone = (id: string) => id === UTC || definitionOf(id) !== undefined;

export function zoneOf(id: string): ICAL.Timezone {
  if (id === UTC) return ICAL.Timezone.utcTimezone;
  const component = definitionOf(id);
  if (!component) throw new Error(`The time zone ${id} is not known.`);
  return new ICAL.Timezone({ component, tzid: id });
}

const zonesIn = (component: ICAL.Component): string[] => [
  ...component
    .getAllProperties()
    .map((property) => property.getFirstParameter("tzid"))
    .filter(Boolean),
  ...component.getAllSubcomponents().flatMap(zonesIn),
];

export function addMissingZones(calendar: ICAL.Component): void {
  const defined = calendar.getAllSubcomponents("vtimezone").map((zone) => zone.getFirstPropertyValue("tzid"));
  for (const id of new Set(zonesIn(calendar))) {
    const component = defined.includes(id) ? undefined : definitionOf(id);
    if (component) calendar.addSubcomponent(component);
  }
}
