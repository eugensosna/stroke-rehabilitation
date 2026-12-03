import { describe, expect, it } from 'vitest'
import { AxiosError, type AxiosResponse } from 'axios'
import { apiErrorMessage } from '../profile_service'

const failed = (status: number, data: unknown) =>
  new AxiosError('x', undefined, undefined, undefined, { status, data } as AxiosResponse)

describe('apiErrorMessage', () => {
  it('прибирає код і назву статусу з повідомлення сервера', () => {
    expect(apiErrorMessage(failed(403, { message: '403 FORBIDDEN "Поточний пароль неправильний"' }), '-')).toBe('Поточний пароль неправильний')
    expect(apiErrorMessage(failed(409, { message: '409 CONFLICT "Email "a" зайнятий"' }), '-')).toBe('Email "a" зайнятий')
  })
  it('звичайне повідомлення не змінює, а для 5xx показує запасне', () => {
    expect(apiErrorMessage(failed(404, { message: 'Не знайдено' }), '-')).toBe('Не знайдено')
    expect(apiErrorMessage(failed(500, { message: 'stack' }), 'запасне')).toBe('запасне')
  })
})
