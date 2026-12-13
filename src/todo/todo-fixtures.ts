import { BaseSetup, Fixture } from '../sdk/session'
import detailT01 from './fixtures/detail-t-01.json'
import error404NotFound from './fixtures/error-404-not-found.json'
import error500 from './fixtures/error-500.json'
import listEmpty from './fixtures/list-empty.json'
import list from './fixtures/list.json'
import updatedT01Done from './fixtures/updated-t-01-done.json'

/** A to-do scenario: the screen to open, the signed-in user, the scripted answers. */
export interface TodoSetup extends BaseSetup {
	/** The signed-in user; `null` starts without a session. */
	userId?: string | null
}

export const USER_ID = 'u-1'

/** The line the server sends with `error-500.json`, shown as is. */
export const SERVER_ERROR = error500.error

/** The line the server sends when the to-do is missing or deleted. */
export const NOT_FOUND_ERROR = error404NotFound.error

/** `GET todos`. */
export function todos(body: unknown, status = 200): Fixture {
	return { call: 'getTodos', status, body }
}

/** `GET todos/{id}`. */
export function todo(id: string, body: unknown, status = 200): Fixture {
	return { call: `getTodo/${id}`, status, body }
}

/** `PATCH todos/{id}` with `{done}`. `delayMs` holds the answer that long once it is out. */
export function update(
	id: string,
	done: boolean,
	body: unknown,
	status = 200,
	delayMs?: number
): Fixture {
	return { call: `updateTodo/${id}?done=${done}`, status, body, delayMs }
}

export {
	detailT01,
	error404NotFound,
	error500,
	list,
	listEmpty,
	updatedT01Done,
}
