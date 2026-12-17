import { test, expect } from '../../fixtures/test'
import { assertLocal, assertLocalFolder, assertWebAddress, expandVariables, parseDotEnv } from '../../lib/settings'

test.describe('the host guard', () => {
  for (const url of ['http://localhost:8086/ixigoui', 'http://127.0.0.1:8090/demmanager', 'http://[::1]:8763/ixigoproxy']) {
    test(`takes ${url}`, () => {
      expect(assertLocal('X', url)).toBe(url)
    })
  }

  for (const url of [
    'https://marco.selfip.net/ixigoui',
    'http://192.168.1.24:8090/demmanager',
    'http://host.docker.internal:8763/ixigoproxy',
    'http://localhost.example.com/ixigoui',
  ]) {
    test(`refuses ${url}`, () => {
      expect(() => assertLocal('X', url)).toThrow(/local stack on this PC only/)
    })
  }

  test('refuses a value that is not an address', () => {
    expect(() => assertLocal('X', 'localhost:8086')).toThrow()
  })

  test('drops a trailing slash', () => {
    expect(assertLocal('X', 'http://localhost:8086/ixigoui/')).toBe('http://localhost:8086/ixigoui')
  })
})

test('parseDotEnv reads KEY=value lines and skips comments', () => {
  const values = parseDotEnv('# comment\nA=1\n\nB = "two words"\r\nC=\'x=y\'\nnot a line\n')
  expect(values).toEqual({ A: '1', B: 'two words', C: 'x=y' })
})

test.describe('the demo folder guard', () => {
  for (const folder of ['C:/Users/someone/ixigo-local/demfiles', 'C:\\Users\\someone\\demfiles', '/home/someone/demfiles']) {
    test(`takes ${folder}`, () => {
      expect(assertLocalFolder('X', folder)).toBe(folder)
    })
  }

  for (const folder of ['\\\\nas\\ixigo-dem-files', '//nas/ixigo-dem-files']) {
    test(`refuses the network path ${folder}`, () => {
      expect(() => assertLocalFolder('X', folder)).toThrow(/network path/)
    })
  }

  test('refuses a relative path', () => {
    expect(() => assertLocalFolder('X', 'demfiles')).toThrow(/absolute/)
  })
})

test.describe('variables in the env file', () => {
  const env = { TEMP: 'C:\\Users\\someone\\AppData\\Local\\Temp', OTHER: 'x' }

  test('a ${NAME} is the environment variable NAME', () => {
    expect(expandVariables('X', '${TEMP}/ixigo-demfiles', env)).toBe('C:\\Users\\someone\\AppData\\Local\\Temp/ixigo-demfiles')
  })

  test('a value without one stays as it is', () => {
    expect(expandVariables('X', 'C:/demfiles', env)).toBe('C:/demfiles')
  })

  test('a variable that is not set stops the run', () => {
    expect(() => expandVariables('LOCAL_DEM_FOLDER', '${NOWHERE}/demfiles', env)).toThrow(/LOCAL_DEM_FOLDER uses \$\{NOWHERE\}/)
  })
})

test.describe('the demo source', () => {
  test('takes an https address and drops a trailing slash', () => {
    expect(assertWebAddress('X', 'https://example.com/demmanager/')).toBe('https://example.com/demmanager')
  })

  for (const url of ['file:///C:/demfiles', 'ftp://example.com/demfiles', 'demmanager']) {
    test(`refuses ${url}`, () => {
      expect(() => assertWebAddress('X', url)).toThrow()
    })
  }
})
