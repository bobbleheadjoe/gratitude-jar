import { moment as obsidianMoment } from "obsidian";

/**
 * The parts of Moment.js this plugin uses, typed here so the code doesn't depend on Moment's own
 * type package being installed. Obsidian ships Moment itself; only its types live elsewhere.
 */
export interface Moment {
	add(amount: number, unit: string): Moment;
	clone(): Moment;
	diff(other: Moment, unit?: string): number;
	format(format?: string): string;
	from(other: Moment): string;
	get(unit: string): number;
	isSame(other: Moment): boolean;
	isValid(): boolean;
	set(values: Record<string, number>): Moment;
	startOf(unit: string): Moment;
	subtract(amount: number, unit: string): Moment;
	valueOf(): number;
	year(): number;
}

export interface MomentFactory {
	(input?: string | number | Date, format?: string, strict?: boolean): Moment;
}

export const moment = obsidianMoment as unknown as MomentFactory;
