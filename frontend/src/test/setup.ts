import { expect } from 'vitest'
import * as matchers from '@testing-library/jest-dom/matchers'

// Registered explicitly rather than through '@testing-library/jest-dom/vitest',
// which assumes a Vitest major that this project does not pin.
expect.extend(matchers as Parameters<typeof expect.extend>[0])
