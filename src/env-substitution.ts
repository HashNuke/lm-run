/**
 * Utility functions for environment variable substitution in configuration values
 */

/**
 * Substitutes environment variables in a string value
 * Replaces values starting with "env." with the corresponding environment variable
 * @param value - The string value that may contain env references
 * @returns The value with environment variables substituted
 */
export function substituteEnvVars(value: string): string {
  if (typeof value !== 'string' || !value.startsWith('env.')) {
    return value;
  }

  // Extract the environment variable name (everything after 'env.')
  const envVarName = value.substring(4); // Remove 'env.' prefix
  
  if (!envVarName) {
    throw new Error('Invalid environment variable reference: missing variable name after "env."');
  }

  const envValue = process.env[envVarName];
  
  if (envValue === undefined) {
    throw new Error(`Environment variable "${envVarName}" is not defined`);
  }

  return envValue;
}

/**
 * Recursively substitutes environment variables in an object's string values
 * @param obj - The object to process
 * @returns The object with environment variables substituted in string values
 */
export function substituteEnvVarsInObject(obj: any): any {
  if (typeof obj === 'string') {
    return substituteEnvVars(obj);
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => substituteEnvVarsInObject(item));
  }
  
  if (obj && typeof obj === 'object') {
    const result: any = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = substituteEnvVarsInObject(value);
    }
    return result;
  }
  
  return obj;
}

/**
 * Substitutes environment variables in a JSON string
 * Parses the JSON, performs substitution, and returns the processed object
 * @param jsonString - JSON string that may contain env references
 * @returns Parsed object with environment variables substituted
 */
export function substituteEnvVarsInJsonString(jsonString: string): any {
  try {
    const parsed = JSON.parse(jsonString);
    return substituteEnvVarsInObject(parsed);
  } catch (error: any) {
    throw new Error(`Invalid JSON string: ${error.message}`);
  }
}