/* Jest mocks for native modules that have no JS implementation in the test environment (bug #177). */
/* global jest */

jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    setRNConfiguration: jest.fn(),
    requestAuthorization: jest.fn(),
    getCurrentPosition: jest.fn(),
    watchPosition: jest.fn(() => 0),
    clearWatch: jest.fn(),
  },
}));

jest.mock('@maplibre/maplibre-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Stub = ({ children }) => React.createElement(View, null, children);
  return { __esModule: true, Map: Stub, Camera: Stub, Marker: Stub, GeoJSONSource: Stub, Layer: Stub };
});

// On-phone storage (US1.4, US6.3, US7.1): an in-memory stand-in
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async k => (store.has(k) ? store.get(k) : null)),
      setItem: jest.fn(async (k, v) => {
        store.set(k, v);
      }),
      removeItem: jest.fn(async k => {
        store.delete(k);
      }),
      removeMany: jest.fn(async keys => keys.forEach(k => store.delete(k))),
      clear: jest.fn(async () => store.clear()),
    },
  };
});

// Screens fetch from the backend on mount; tests never reach the network
global.fetch = jest.fn(() => Promise.reject(new Error('No network in tests')));
