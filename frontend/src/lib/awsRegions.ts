/** Common AWS commercial regions for dropdowns (Cost, credentials, explorers). */
export const AWS_COMMON_REGIONS: { code: string; label: string }[] = [
  { code: "us-east-1", label: "US East (N. Virginia)" },
  { code: "us-east-2", label: "US East (Ohio)" },
  { code: "us-west-1", label: "US West (N. California)" },
  { code: "us-west-2", label: "US West (Oregon)" },
  { code: "ca-central-1", label: "Canada (Central)" },
  { code: "ca-west-1", label: "Canada West (Calgary)" },
  { code: "eu-west-1", label: "Europe (Ireland)" },
  { code: "eu-west-2", label: "Europe (London)" },
  { code: "eu-west-3", label: "Europe (Paris)" },
  { code: "eu-central-1", label: "Europe (Frankfurt)" },
  { code: "eu-central-2", label: "Europe (Zurich)" },
  { code: "eu-north-1", label: "Europe (Stockholm)" },
  { code: "eu-south-1", label: "Europe (Milan)" },
  { code: "eu-south-2", label: "Europe (Spain)" },
  { code: "ap-east-1", label: "Asia Pacific (Hong Kong)" },
  { code: "ap-south-1", label: "Asia Pacific (Mumbai)" },
  { code: "ap-south-2", label: "Asia Pacific (Hyderabad)" },
  { code: "ap-southeast-1", label: "Asia Pacific (Singapore)" },
  { code: "ap-southeast-2", label: "Asia Pacific (Sydney)" },
  { code: "ap-southeast-3", label: "Asia Pacific (Jakarta)" },
  { code: "ap-southeast-4", label: "Asia Pacific (Melbourne)" },
  { code: "ap-southeast-5", label: "Asia Pacific (Malaysia)" },
  { code: "ap-northeast-1", label: "Asia Pacific (Tokyo)" },
  { code: "ap-northeast-2", label: "Asia Pacific (Seoul)" },
  { code: "ap-northeast-3", label: "Asia Pacific (Osaka)" },
  { code: "sa-east-1", label: "South America (São Paulo)" },
  { code: "me-south-1", label: "Middle East (Bahrain)" },
  { code: "me-central-1", label: "Middle East (UAE)" },
  { code: "me-east-1", label: "Middle East (Israel)" },
  { code: "af-south-1", label: "Africa (Cape Town)" },
  { code: "il-central-1", label: "Israel (Tel Aviv)" },
];

const codes = new Set(AWS_COMMON_REGIONS.map((r) => r.code));

/** If value is not in the common list, keep it as a one-off option (e.g. legacy saved region). */
export function isKnownAwsRegion(code: string): boolean {
  return codes.has(code);
}
