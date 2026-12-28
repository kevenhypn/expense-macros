module.exports = ({ config }) => {
  const baseUrl = process.env.EXPENSE_MACROS_BASE_PATH;
  if (baseUrl && !/^\/(?:[\w.-]+\/)*[\w.-]+$/.test(baseUrl)) {
    throw new Error("EXPENSE_MACROS_BASE_PATH must be a path such as /expense-macros.");
  }

  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const plugins = [...(config.plugins ?? [])];
  if (iosClientId) {
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(iosClientId)) {
      throw new Error("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID must be an iOS OAuth client ID.");
    }
    plugins.push(["@react-native-google-signin/google-signin", {
      iosUrlScheme: iosClientId.split(".").reverse().join("."),
    }]);
  }

  return { ...config, plugins, experiments: { ...config.experiments, ...(baseUrl && { baseUrl }) } };
};
