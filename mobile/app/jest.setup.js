/* Jest mocks for native modules that have no JS implementation in the test environment (bug #177). */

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
  return { __esModule: true, Map: Stub, Camera: Stub, Marker: Stub };
});

// Screens fetch from the backend on mount; tests never reach the network
global.fetch = jest.fn(() => Promise.reject(new Error('No network in tests')));
