/** An error whose message is safe and useful to show to the person or agent. */
export class UserError extends Error {
  readonly status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export const notFound = (what: string) => new UserError(`That ${what} no longer exists.`, 404)
