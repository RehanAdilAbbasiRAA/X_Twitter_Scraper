import { request } from './client.js'

export function analyzeWithOllama({ text, target, commenter }) {
  return request('/api/v1/ollama/analyze', {
    method: 'POST',
    body: JSON.stringify({ text, target, commenter }),
  })
}
