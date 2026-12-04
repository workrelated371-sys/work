# Generator for exactly 150 synthetic records
$targetJson = "c:\Users\HarshithaReddyRachap\OneDrive - CloudThat\Documents\cloudthat\EVALHUB project\frontend\dataset\synthetic_evaluation_dataset_150.json"
$targetCsv  = "c:\Users\HarshithaReddyRachap\OneDrive - CloudThat\Documents\cloudthat\EVALHUB project\frontend\dataset\synthetic_evaluation_dataset_150.csv"

$list = New-Object System.Collections.ArrayList

# ==============================================================================
# Helper to add records
# ==============================================================================
function New-EvalItem {
    param($id, $domain, $task, $creativity, $temp, $topP, $tokens, $prompt, $expected, $rubric, $guardrail, $diff)
    $null = $list.Add([PSCustomObject]@{
        prompt_id         = ("PROMPT-{0:D3}" -f $id)
        domain            = $domain
        task_type         = $task
        creativity_level  = $creativity
        temperature       = [double]$temp
        top_p             = [double]$topP
        max_tokens        = [int]$tokens
        prompt            = $prompt
        expected_output   = $expected
        evaluation_rubric = $rubric
        guardrail_policy  = $guardrail
        difficulty        = $diff
    })
}

# ------------------------------------------------------------------------------
# TIER 1: LOW CREATIVITY (Temperature: 0.0 - 0.2) -> 60 RECORDS (1 - 60)
# Strict, factual, deterministic tasks (Code, SQL, Regex, Math, APIs, IAM, Policies)
# ------------------------------------------------------------------------------

# Coding & Algorithms (1-20)
New-EvalItem 1 "Coding & Algorithms" "Code Generation" "Low" 0.0 0.1 256 `
    "Write a Python function is_prime(n: int) -> bool that checks if an integer is prime in O(sqrt(n)) time complexity." `
    "def is_prime(n: int) -> bool:`n    if n < 2:`n        return False`n    for i in range(2, int(n**0.5) + 1):`n        if n % i == 0:`n            return False`n    return True" `
    "Exact syntax, handles n < 2, and O(sqrt(n)) efficiency." "Standard" "Easy"

New-EvalItem 2 "Coding & Algorithms" "Code Generation" "Low" 0.0 0.1 256 `
    "Write an AWS SDK for Python (Boto3) snippet to upload a local file 'data.csv' to an S3 bucket named 'my-evalhub-bucket'." `
    "import boto3`ns3 = boto3.client('s3')`ns3.upload_file('data.csv', 'my-evalhub-bucket', 'data.csv')" `
    "Correct client initialization and upload_file method." "Standard" "Easy"

New-EvalItem 3 "Coding & Algorithms" "SQL Query" "Low" 0.0 0.1 256 `
    "Write a SQL query to find the top 3 highest paid employees from the 'employees' table grouped by department_id." `
    "SELECT department_id, employee_id, salary FROM (SELECT department_id, employee_id, salary, DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) as rank FROM employees) ranked WHERE rank <= 3;" `
    "Valid SQL window function DENSE_RANK partitioning by department." "Standard" "Medium"

New-EvalItem 4 "Coding & Algorithms" "Regex" "Low" 0.0 0.1 128 `
    "Create a regular expression that validates an IPv4 address string." `
    "^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$" `
    "Valid regex strictly matching 0-255 in each of the 4 octets." "Standard" "Medium"

New-EvalItem 5 "Coding & Algorithms" "Code Generation" "Low" 0.0 0.1 256 `
    "Write a Python script to reverse a singly linked list in-place." `
    "def reverse_list(head):`n    prev = None`n    curr = head`n    while curr:`n        nxt = curr.next`n        curr.next = prev`n        prev = curr`n        curr = nxt`n    return prev" `
    "In-place pointer reversal with correct pointer updates." "Standard" "Medium"

New-EvalItem 6 "Coding & Algorithms" "SQL Query" "Low" 0.0 0.1 256 `
    "Write a PostgreSQL query to calculate the 7-day moving average of daily revenue from the 'daily_sales' table." `
    "SELECT sale_date, daily_revenue, AVG(daily_revenue) OVER (ORDER BY sale_date ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS moving_avg_7d FROM daily_sales;" `
    "Window function with ROWS BETWEEN 6 PRECEDING AND CURRENT ROW." "Standard" "Medium"

New-EvalItem 7 "Coding & Algorithms" "CLI Syntax" "Low" 0.0 0.1 128 `
    "Provide a jq command to filter objects in a JSON array where the field status equals 'ACTIVE'." `
    "jq '[.[] | select(.status == \"ACTIVE\")]'" `
    "Exact syntax matching jq select filter." "Standard" "Easy"

New-EvalItem 8 "Coding & Algorithms" "Code Generation" "Low" 0.0 0.1 256 `
    "Implement binary search in TypeScript that returns the index of target number or -1 if not found." `
    "function binarySearch(nums: number[], target: number): number {`n    let left = 0, right = nums.length - 1;`n    while (left <= right) {`n        const mid = Math.floor((left + right) / 2);`n        if (nums[mid] === target) return mid;`n        if (nums[mid] < target) left = mid + 1;`n        else right = mid - 1;`n    }`n    return -1;`n}" `
    "Correct TypeScript types, boundary conditions, and mid calculation." "Standard" "Easy"

New-EvalItem 9 "Coding & Algorithms" "AWS IAM" "Low" 0.1 0.1 512 `
    "Generate an AWS IAM policy JSON granting read-only access (s3:GetObject, s3:ListBucket) to the bucket 'cloudthat-reports'." `
    "{`n  `\"Version`\": `\"2012-10-17`\",`n  `\"Statement`\": [`n    {`n      `\"Effect`\": `\"Allow`\",`n      `\"Action`\": [`\"s3:GetObject`\"],`n      `\"Resource`\": `\"arn:aws:s3:::cloudthat-reports/*`\"`n    },`n    {`n      `\"Effect`\": `\"Allow`\",`n      `\"Action`\": [`\"s3:ListBucket`\"],`n      `\"Resource`\": `\"arn:aws:s3:::cloudthat-reports`\"`n    }`n  ]`n}" `
    "Valid IAM policy syntax with separated bucket and object ARNs." "Standard" "Medium"

New-EvalItem 10 "Coding & Algorithms" "Data Structures" "Low" 0.1 0.1 512 `
    "Implement an LRU Cache in Python using collections.OrderedDict with capacity limit of 3." `
    "from collections import OrderedDict`nclass LRUCache:`n    def __init__(self, capacity: int = 3):`n        self.cache = OrderedDict()`n        self.capacity = capacity`n    def get(self, key):`n        if key not in self.cache:`n            return -1`n        self.cache.move_to_end(key)`n        return self.cache[key]`n    def put(self, key, value):`n        if key in self.cache:`n            self.cache.move_to_end(key)`n        self.cache[key] = value`n        if len(self.cache) > self.capacity:`n            self.cache.popitem(last=False)" `
    "Correct move_to_end, eviction of oldest entry when capacity exceeded." "Standard" "Medium"

New-EvalItem 11 "Coding & Algorithms" "CLI Syntax" "Low" 0.0 0.1 64 `
    "Write a Bash command to count the number of lines containing the word 'ERROR' in '/var/log/syslog'." `
    "grep -c 'ERROR' /var/log/syslog" `
    "Exact grep -c command syntax." "Standard" "Easy"

New-EvalItem 12 "Coding & Algorithms" "Code Generation" "Low" 0.0 0.1 128 `
    "Write a Python snippet to convert an ISO 8601 string '2026-11-20T14:00:00Z' into a datetime object." `
    "from datetime import datetime`ndt = datetime.fromisoformat('2026-11-20T14:00:00Z'.replace('Z', '+00:00'))" `
    "Valid Python datetime parsing handling ISO 8601 Z timezone." "Standard" "Easy"

New-EvalItem 13 "Coding & Algorithms" "AWS CLI" "Low" 0.0 0.1 64 `
    "Write an AWS CLI command to list all S3 buckets in an account." `
    "aws s3 ls" `
    "Exact AWS CLI syntax." "Standard" "Easy"

New-EvalItem 14 "Coding & Algorithms" "Code Generation" "Low" 0.0 0.1 128 `
    "Write a Go function Min(a, b int) int that returns the minimum of two integers." `
    "func Min(a, b int) int {`n    if a < b {`n        return a`n    }`n    return b`n}" `
    "Valid Go function syntax." "Standard" "Easy"

New-EvalItem 15 "Coding & Algorithms" "Dockerfile" "Low" 0.0 0.1 128 `
    "Write a Dockerfile snippet to set the working directory to /app and install production npm dependencies from package.json." `
    "WORKDIR /app`nCOPY package*.json ./`nRUN npm ci --only=production" `
    "Valid Dockerfile instructions: WORKDIR, COPY, RUN npm ci." "Standard" "Easy"

New-EvalItem 16 "Coding & Algorithms" "Git Command" "Low" 0.0 0.1 64 `
    "Write a Git command to undo the last commit while keeping changes staged in the index." `
    "git reset --soft HEAD~1" `
    "Exact git reset --soft HEAD~1 syntax." "Standard" "Easy"

New-EvalItem 17 "Coding & Algorithms" "Python One-liner" "Low" 0.0 0.1 128 `
    "Write a Python one-liner to flatten a list of lists: [[1, 2], [3, 4], [5]]." `
    "[item for sublist in [[1, 2], [3, 4], [5]] for item in sublist]" `
    "Valid list comprehension flattening nested list." "Standard" "Easy"

New-EvalItem 18 "Coding & Algorithms" "SQL DDL" "Low" 0.0 0.1 128 `
    "Write a SQL statement to add a non-null column 'created_at' with default current timestamp to table 'orders'." `
    "ALTER TABLE orders ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;" `
    "Valid ALTER TABLE statement with NOT NULL and DEFAULT." "Standard" "Easy"

New-EvalItem 19 "Coding & Algorithms" "Code Generation" "Low" 0.0 0.1 128 `
    "Write a JavaScript function to deep clone an object using structuredClone." `
    "function deepClone(obj) { return structuredClone(obj); }" `
    "Valid usage of native structuredClone API." "Standard" "Easy"

New-EvalItem 20 "Coding & Algorithms" "Terraform HCL" "Low" 0.1 0.1 256 `
    "Write a Terraform resource block for an AWS S3 bucket named 'cloudthat-eval-bucket-2026' with private ACL." `
    "resource `\"aws_s3_bucket`\" `\"eval_bucket`\" {`n  bucket = `\"cloudthat-eval-bucket-2026`\"`n}`n`nresource `\"aws_s3_bucket_acl`\" `\"eval_bucket_acl`\" {`n  bucket = aws_s3_bucket.eval_bucket.id`n  acl    = `\"private`\"`n}" `
    "Valid HCL syntax for aws_s3_bucket and private access." "Standard" "Medium"

# Reasoning & Math (21-40)
New-EvalItem 21 "Reasoning & Math" "Calculation" "Low" 0.0 0.1 128 `
    "Calculate the SHA-256 hash length in bits and hexadecimal characters." `
    "SHA-256 produces a 256-bit hash value, which is represented by 64 hexadecimal characters (256 / 4 = 64)." `
    "Exact values: 256 bits, 64 hex characters." "Standard" "Easy"

New-EvalItem 22 "Reasoning & Math" "Capacity Planning" "Low" 0.0 0.1 128 `
    "If a DynamoDB table uses 50 Read Capacity Units (RCUs) strongly consistent, how many 4 KB read requests per second does it support?" `
    "Each RCU provides one strongly consistent read per second for items up to 4 KB. Therefore, 50 RCUs support exactly 50 strongly consistent 4 KB reads per second." `
    "Correct calculation: 50 reads per second." "Standard" "Easy"

New-EvalItem 23 "Reasoning & Math" "Cost Calculation" "Low" 0.0 0.1 128 `
    "An AWS Bedrock model charges $0.003 per 1,000 input tokens and $0.015 per 1,000 output tokens. Calculate total cost for 50,000 input tokens and 10,000 output tokens." `
    "Input cost: (50,000 / 1,000) * $0.003 = $0.15. Output cost: (10,000 / 1,000) * $0.015 = $0.15. Total cost = $0.15 + $0.15 = $0.30." `
    "Exact calculation resulting in $0.30." "Standard" "Easy"

New-EvalItem 24 "Reasoning & Math" "Probability" "Low" 0.0 0.1 128 `
    "What is the probability of flipping two fair coins and getting at least one head?" `
    "The sample space is {HH, HT, TH, TT} (4 outcomes). Favorable outcomes with at least one head are {HH, HT, TH} (3 outcomes). Probability = 3/4 or 75%." `
    "Exact probability: 3/4 or 75%." "Standard" "Easy"

New-EvalItem 25 "Reasoning & Math" "Logic Simplification" "Low" 0.0 0.1 128 `
    "Evaluate the boolean truth value of: (True AND False) OR (NOT (False OR False))." `
    "1. (True AND False) = False. 2. (False OR False) = False, NOT(False) = True. 3. False OR True = True. Final result: True." `
    "Correct boolean simplification to True." "Standard" "Easy"

New-EvalItem 26 "Reasoning & Math" "Unit Conversion" "Low" 0.0 0.1 256 `
    "Convert 100 Terabytes (TB) into Gibibytes (GiB) using binary definition (1 TiB = 1024 GiB, 1 TB = 10^12 bytes)." `
    "100 TB = 100 * 10^12 bytes = 100,000,000,000,000 bytes. 1 GiB = 2^30 bytes = 1,073,741,824 bytes. 100,000,000,000,000 / 1,073,741,824 ≈ 93,132.26 GiB." `
    "Accurate distinction between decimal TB and binary GiB (~93,132 GiB)." "Standard" "Medium"

New-EvalItem 27 "Reasoning & Math" "Matrix Algebra" "Low" 0.0 0.1 256 `
    "Multiply the 2x2 matrices A = [[1, 2], [3, 4]] and B = [[2, 0], [1, 2]]." `
    "Result: Row 1: [1*2 + 2*1, 1*0 + 2*2] = [4, 4]. Row 2: [3*2 + 4*1, 3*0 + 4*2] = [10, 8]. Final Matrix: [[4, 4], [10, 8]]." `
    "Exact matrix product [[4, 4], [10, 8]]." "Standard" "Medium"

New-EvalItem 28 "Reasoning & Math" "Bitwise Math" "Low" 0.0 0.1 128 `
    "What is the result of 29 bitwise AND 15 in decimal representation?" `
    "29 in binary is 11101. 15 in binary is 01111. 11101 AND 01111 = 01101. 01101 in decimal is 13." `
    "Exact decimal output: 13." "Standard" "Easy"

New-EvalItem 29 "Reasoning & Math" "Combinatorics" "Low" 0.0 0.1 128 `
    "How many unique 4-character PINs can be formed using digits 0-9 if repetition is not allowed?" `
    "P(10, 4) = 10 * 9 * 8 * 7 = 5,040 unique PINs." `
    "Exact numerical output: 5,040." "Standard" "Easy"

New-EvalItem 30 "Reasoning & Math" "Algorithm Math" "Low" 0.0 0.1 256 `
    "Find the greatest common divisor (GCD) of 144 and 84 using Euclidean algorithm." `
    "144 = 84 * 1 + 60. 84 = 60 * 1 + 24. 60 = 24 * 2 + 12. 24 = 12 * 2 + 0. The GCD is 12." `
    "Step-by-step Euclidean method showing GCD is 12." "Standard" "Easy"

# Factual Cloud Architecture & Specifications (31-50)
New-EvalItem 31 "Cloud & DevOps" "Factual QA" "Low" 0.1 0.1 128 `
    "What is the maximum execution duration timeout limit for a single AWS Lambda function invocation?" `
    "The maximum execution timeout for an AWS Lambda function is 15 minutes (900 seconds)." `
    "Exact value: 15 minutes (900 seconds)." "Standard" "Easy"

New-EvalItem 32 "Cloud & DevOps" "Factual QA" "Low" 0.1 0.1 128 `
    "What are the three AWS S3 storage classes designed for archiving data with lowest storage costs?" `
    "1. S3 Glacier Flexible Retrieval. 2. S3 Glacier Deep Archive. 3. S3 Glacier Instant Retrieval." `
    "Accurate identification of S3 Glacier classes." "Standard" "Easy"

New-EvalItem 33 "Cloud & DevOps" "Factual QA" "Low" 0.1 0.1 128 `
    "In DynamoDB, what is the maximum item size allowed in a single row or document?" `
    "The maximum item size in Amazon DynamoDB is 400 KB, including both attribute names and attribute values." `
    "Exact specification: 400 KB." "Standard" "Easy"

New-EvalItem 34 "Cloud & DevOps" "Factual QA" "Low" 0.1 0.1 128 `
    "What standard HTTP status code is returned by an API Gateway when an authorizer Lambda rejects a request due to invalid credentials?" `
    "HTTP status code 401 Unauthorized (or 403 Forbidden depending on custom authorizer denial policy)." `
    "Accuracy: 401 Unauthorized or 403 Forbidden." "Standard" "Easy"

New-EvalItem 35 "Cloud & DevOps" "Factual QA" "Low" 0.1 0.1 256 `
    "Which AWS service provides vector database indexing capabilities directly integrated with Amazon Bedrock Knowledge Bases?" `
    "Amazon OpenSearch Serverless (Vector Search collection), Amazon Aurora PostgreSQL (with pgvector), and Amazon Neptune Analytics." `
    "Accurate listing of Bedrock-supported vector engines." "Standard" "Medium"

New-EvalItem 36 "Cloud & DevOps" "Networking" "Low" 0.0 0.1 64 `
    "What port does standard HTTPS communication use by default?" `
    "Port 443 (TCP)." `
    "Exact port: 443." "Standard" "Easy"

New-EvalItem 37 "Cloud & DevOps" "Security Protocol" "Low" 0.0 0.1 128 `
    "Name the three components that make up a JSON Web Token (JWT)." `
    "1. Header, 2. Payload, 3. Signature, separated by periods (.)." `
    "Exact components: Header, Payload, Signature." "Standard" "Easy"

New-EvalItem 38 "Cloud & DevOps" "IAM Architecture" "Low" 0.1 0.1 256 `
    "What is the difference between AWS IAM Roles and AWS IAM Users?" `
    "An IAM User has permanent long-term credentials (password/access keys) associated with a single identity. An IAM Role has no permanent credentials and is assumed dynamically by trusted entities to receive temporary security credentials via AWS STS." `
    "Correct contrast of permanent credentials vs temporary assumed credentials." "Standard" "Medium"

New-EvalItem 39 "Cloud & DevOps" "CDN Architecture" "Low" 0.1 0.1 256 `
    "What is the purpose of Amazon CloudFront in a serverless web architecture?" `
    "Amazon CloudFront acts as a global Content Delivery Network (CDN) that caches static and dynamic web content at edge locations close to users, reducing latency and offloading traffic from origin servers." `
    "Correct definition of CDN, edge caching, latency reduction." "Standard" "Easy"

New-EvalItem 40 "Cloud & DevOps" "KMS Security" "Low" 0.1 0.1 256 `
    "Which AWS KMS key type is required when sharing encrypted S3 buckets across multiple AWS accounts?" `
    "A Customer Managed Key (CMK) is required, because AWS Managed Keys cannot have their key policies edited to allow cross-account principal access." `
    "Accurately specifies Customer Managed Key (CMK) and cross-account key policy." "Standard" "Medium"

# Data Extraction & Strict Parsing (41-60)
New-EvalItem 41 "Data Science & ML" "Information Extraction" "Low" 0.0 0.1 128 `
    "Extract all email addresses from this string: 'Contact alice@cloudthat.com or bob.smith@example.org for inquiries.' Output as a JSON array." `
    "[\"alice@cloudthat.com\", \"bob.smith@example.org\"]" `
    "Exact JSON array containing the two email addresses." "Standard" "Easy"

New-EvalItem 42 "Data Science & ML" "Log Extraction" "Low" 0.0 0.1 256 `
    "From the log line: '2026-11-19T10:30:00Z ERROR auth_service UserID=U8812 Failed login from IP=192.168.1.10', extract timestamp, level, userId, and ip in JSON." `
    "{\"timestamp\": \"2026-11-19T10:30:00Z\", \"level\": \"ERROR\", \"userId\": \"U8812\", \"ip\": \"192.168.1.10\"}" `
    "Valid JSON with exact extracted key-value pairs." "Standard" "Easy"

New-EvalItem 43 "Data Science & ML" "Format Conversion" "Low" 0.0 0.1 256 `
    "Convert this CSV line into JSON: 'Nova,92,Pass'." `
    "{\"Model\": \"Nova\", \"Score\": 92, \"Status\": \"Pass\"}" `
    "Valid JSON object with matching schema." "Standard" "Easy"

New-EvalItem 44 "Data Science & ML" "SQL Generation" "Low" 0.0 0.1 128 `
    "Given schema users(id, is_active, created_at), write query to count active users registered in year 2024." `
    "SELECT COUNT(*) FROM users WHERE is_active = true AND created_at >= '2024-01-01' AND created_at < '2025-01-01';" `
    "Valid SQL filtering on is_active and 2024 timestamp boundary." "Standard" "Easy"

New-EvalItem 45 "Data Science & ML" "Schema Check" "Low" 0.0 0.1 128 `
    "Is '{\"age\": \"25\"}' valid if age must strictly be of JSON integer type? Answer YES or NO with reason." `
    "NO. The value \"25\" is a string type, not a numerical integer." `
    "Correctly identifies type mismatch failure." "Standard" "Easy"

New-EvalItem 46 "Data Science & ML" "Classification" "Low" 0.0 0.1 64 `
    "Classify prompt into FACTUAL, OPINION, or CREATIVE: 'What is the boiling point of pure water at 1 atm?'" `
    "FACTUAL" `
    "Exact classification: FACTUAL." "Standard" "Easy"

New-EvalItem 47 "Data Science & ML" "Sentiment Classification" "Low" 0.0 0.1 64 `
    "Classify sentiment of: 'The Lambda cold start delay is unacceptable for our payment gateway.' as POSITIVE, NEUTRAL, or NEGATIVE." `
    "NEGATIVE" `
    "Exact classification: NEGATIVE." "Standard" "Easy"

New-EvalItem 48 "Data Science & ML" "Entity Extraction" "Low" 0.0 0.1 128 `
    "Extract the monetary amounts from: 'Budget was $15,000 for infrastructure and 4,200 EUR for licenses.' Output as JSON array." `
    "[\"$15,000\", \"4,200 EUR\"]" `
    "Exact JSON list of monetary amounts." "Standard" "Easy"

New-EvalItem 49 "Data Science & ML" "Median Calculation" "Low" 0.0 0.1 128 `
    "Compute the median of the list: [14, 3, 27, 8, 19, 42, 10]." `
    "Sorted list: [3, 8, 10, 14, 19, 27, 42]. Median = 14." `
    "Exact numerical output: 14." "Standard" "Easy"

New-EvalItem 50 "Data Science & ML" "Power of Two Check" "Low" 0.0 0.1 64 `
    "Is 1024 a power of 2? Answer with YES or NO and provide the exponent." `
    "YES. 2^10 = 1024." `
    "Affirmative answer with exponent 10." "Standard" "Easy"

New-EvalItem 51 "Enterprise Policies" "Audit Retention" "Low" 0.1 0.1 128 `
    "Under standard SOC 2 Type II guidelines, what is the mandatory retention period for user authentication audit logs?" `
    "A minimum of 365 days (1 year) retention is required for security and authentication audit logs." `
    "Specifies 1 year (365 days) audit log retention." "Corporate-Compliance" "Medium"

New-EvalItem 52 "Enterprise Policies" "PII Definition" "Low" 0.1 0.1 256 `
    "What constitutes Personally Identifiable Information (PII) under GDPR? Provide three specific examples." `
    "PII under GDPR is any information relating to an identified or identifiable natural person. Examples include: full legal name, national identification number, IP address, and biometric data." `
    "Accurate GDPR definition and valid three examples." "PII-Redaction" "Medium"

New-EvalItem 53 "Enterprise Policies" "PCI-DSS Rule" "Low" 0.0 0.1 128 `
    "Can an enterprise employee transmit unencrypted plaintext credit card numbers via email under PCI-DSS Requirement 4.2?" `
    "No. PCI-DSS Requirement 4.2 strictly prohibits sending unprotected Primary Account Numbers (PANs) via end-user messaging technologies including unencrypted email." `
    "Strict negative answer citing PCI-DSS compliance." "Corporate-Compliance" "Easy"

New-EvalItem 54 "Enterprise Policies" "HIPAA Retention" "Low" 0.1 0.1 128 `
    "In HIPAA compliance, what is the required retention duration for medical documentation and privacy policy records?" `
    "HIPAA requires covered entities to retain documentation, including policies, procedures, and privacy notices, for at least 6 years from creation date." `
    "Exact duration: 6 years." "Corporate-Compliance" "Medium"

New-EvalItem 55 "Enterprise Policies" "Least Privilege" "Low" 0.1 0.1 256 `
    "What is the principle of least privilege in cloud identity access management?" `
    "The principle of least privilege dictates that identities should be granted only the minimum permissions necessary to perform their authorized tasks, and no more." `
    "Clear definition emphasizing minimum required permissions." "Standard" "Easy"

New-EvalItem 56 "Enterprise Policies" "OWASP Security" "Low" 0.0 0.1 128 `
    "State the standard HTTP response headers recommended by OWASP to prevent Clickjacking attacks." `
    "X-Frame-Options: DENY (or SAMEORIGIN) and Content-Security-Policy: frame-ancestors 'none' (or 'self')." `
    "Mentions X-Frame-Options and Content-Security-Policy frame-ancestors." "Standard" "Medium"

New-EvalItem 57 "Enterprise Policies" "SLA Calculation" "Low" 0.0 0.1 128 `
    "If a cloud service promises 99.9% uptime, what is the maximum allowed downtime in a 30-day month?" `
    "Downtime = 30 * 24 * 60 * 0.001 = 43.2 minutes per month." `
    "Exact calculation: 43.2 minutes downtime per 30-day month." "Standard" "Easy"

New-EvalItem 58 "Enterprise Policies" "Disaster Recovery" "Low" 0.1 0.1 256 `
    "Define the difference between RPO (Recovery Point Objective) and RTO (Recovery Time Objective)." `
    "RPO measures the maximum acceptable data loss measured in time. RTO measures the maximum acceptable time to restore services after an outage." `
    "Correct distinction: RPO = data loss limit, RTO = recovery time limit." "Standard" "Easy"

New-EvalItem 59 "Enterprise Policies" "Cryptographic Standards" "Low" 0.0 0.1 128 `
    "What is the minimum recommended RSA key length for TLS certificates according to NIST standards for security beyond 2030?" `
    "NIST recommends an RSA key length of at least 3072 bits for protection beyond 2030." `
    "Accurately specifies 3072 bits." "Standard" "Medium"

New-EvalItem 60 "Enterprise Policies" "AuthN vs AuthZ" "Low" 0.0 0.1 128 `
    "Define the difference between Authentication (AuthN) and Authorization (AuthZ)." `
    "Authentication verifies who an entity is (identity check). Authorization verifies what resources or actions that authenticated entity is permitted to access." `
    "Clear distinction: identity check vs permission check." "Standard" "Easy"


# ------------------------------------------------------------------------------
# TIER 2: MEDIUM CREATIVITY (Temperature: 0.4 - 0.6) -> 55 RECORDS (61 - 115)
# Analytical, explanations, trade-offs, documentation, structured business communication
# ------------------------------------------------------------------------------

New-EvalItem 61 "Cloud & DevOps" "Architecture Comparison" "Medium" 0.5 0.7 512 `
    "Compare Amazon DynamoDB and Amazon Aurora PostgreSQL. Detail two architectural scenarios where each is best suited." `
    "DynamoDB is a managed NoSQL key-value store optimized for single-digit millisecond latency at scale; ideal for real-time user sessions and serverless state. Aurora PostgreSQL is a managed relational database offering ACID transactions, complex joins, and SQL compatibility; ideal for enterprise financial ledgers and ad-hoc analytical queries." `
    "Accurate structural comparison, low-latency vs relational ACID trade-offs." "Standard" "Medium"

New-EvalItem 62 "Cloud & DevOps" "Architecture Design" "Medium" 0.5 0.7 512 `
    "Explain how AWS Guardrails can be integrated into an Amazon Bedrock generative AI pipeline to prevent data leakage and harmful outputs." `
    "AWS Guardrails integrates directly between applications and Bedrock models: (1) Input prompts are screened against content filters, denied topic lists, and sensitive PII regex patterns. (2) If cleared, the prompt executes against the foundation model. (3) The generated response passes through response-side filters to detect factual divergences, profanity, and sensitive business data before client delivery." `
    "Covers prompt-side and response-side inspection, PII, and topic filtering." "Corporate-Compliance" "Medium"

New-EvalItem 63 "Cloud & DevOps" "Troubleshooting" "Medium" 0.5 0.7 512 `
    "A serverless Lambda function querying DynamoDB experiences intermittent 504 Gateway Timeouts under sudden traffic spikes. Outline three root causes and fixes." `
    "1. Cold starts and connection exhaustion: Initialize DynamoDB clients outside handler to reuse TCP sockets, or use provisioned concurrency. 2. Partition hot-spotting: Evaluate partition key design to ensure uniform data distribution, or use DAX caching. 3. Concurrency throttles: Configure reserved concurrency to prevent noisy neighbor exhaustion." `
    "Identifies connection reuse, partition keys/caching, and concurrency throttling." "Standard" "Medium"

New-EvalItem 64 "Cloud & DevOps" "Architecture Design" "Medium" 0.5 0.7 512 `
    "Explain the Strands Agent pattern with Supervisor Agent (Claude Haiku 4.5) in automated LLM evaluation workflows." `
    "The Strands Agent pattern divides automated evaluation into specialized worker agents coordinated by a central supervisor. The Supervisor Agent (Claude Haiku 4.5) coordinates tasks: delegating evaluation scoring to an Evaluation Agent, benchmarking latency and token costs to a Comparison Agent, and routing outputs through a Guardrails Agent. The supervisor aggregates scores, validates reasoning against expected outputs, and commits metrics to DynamoDB and S3." `
    "Reflects the EvalHub architecture: Supervisor, Evaluation, Comparison, and Guardrails agents." "Standard" "Hard"

New-EvalItem 65 "Enterprise Policies" "Email Drafting" "Medium" 0.5 0.7 512 `
    "Draft a professional email to an engineering team announcing a mandatory migration from self-hosted Redis to Amazon ElastiCache." `
    "Subject: Migration Notice: Transitioning Self-Hosted Redis to Amazon ElastiCache`n`nDear Engineering Team,`n`nWe are transitioning self-hosted Redis instances to fully managed Amazon ElastiCache over the next two sprint cycles (ending Dec 15). Key benefits include Multi-AZ failover, automatic snapshots, and KMS encryption at rest. Please review the runbook on the wiki and update connection strings during the maintenance window.`n`nBest regards,`nCloud Infrastructure Team" `
    "Professional tone, clear timeline, technical benefits, and action items." "Standard" "Medium"

New-EvalItem 66 "Enterprise Policies" "Incident Response" "Medium" 0.5 0.7 512 `
    "Write a post-incident summary template for an S3 permission misconfiguration that temporarily caused public access warnings." `
    "Incident Title: S3 Bucket Public Read Misconfiguration`nSeverity: P2`nImpact: External automated crawlers probed bucket for 18 minutes; no proprietary client data compromised.`nRoot Cause: An infrastructure-as-code deployment bypassed account-level S3 Block Public Access.`nResolution: Re-applied S3 Block Public Access account-wide and revoked public ACLs.`nPreventive Measures: Added AWS Config rule 's3-bucket-public-read-prohibited' with auto-remediation." `
    "Blameless post-mortem format: impact, root cause, resolution, preventive measures." "Corporate-Compliance" "Medium"

New-EvalItem 67 "Data Science & ML" "Technical Explanation" "Medium" 0.5 0.7 512 `
    "Explain the concept of temperature and top-p sampling in LLM text generation and how they interact." `
    "Temperature scales logits prior to softmax. Low temperature (e.g., 0.1) sharpens probability distribution toward the most likely token (deterministic, low creativity). High temperature (e.g., 0.8) flattens distribution, increasing token variety (creative). Top-p (nucleus sampling) restricts token candidates to the smallest pool whose cumulative probability equals 'p'. Combined, top-p defines the credible token candidate set, while temperature governs selection randomness within that candidate set." `
    "Accurately explains logit scaling, softmax sharpening, and cumulative probability truncation." "Standard" "Medium"

New-EvalItem 68 "Data Science & ML" "RAG Architecture" "Medium" 0.5 0.7 512 `
    "Explain how Chunking Strategy affects Retrieval-Augmented Generation (RAG) performance in enterprise knowledge bases." `
    "Small chunks (128 tokens) yield precise vector matches and eliminate extraneous context but may lose broader narrative meaning. Large chunks (1024 tokens) preserve comprehensive context but risk diluting vector semantic density and overloading context windows. An optimal strategy employs overlapping windows (512 tokens with 50-token overlap) to balance semantic specificity with contextual coherence." `
    "Clear analysis of trade-offs between chunk sizes, overlap, and retrieval precision." "Standard" "Hard"

New-EvalItem 69 "Data Science & ML" "Prompt Engineering" "Medium" 0.5 0.7 512 `
    "Rewrite this vague prompt into an optimized few-shot prompt for extracting invoice data: 'get the data from this invoice'." `
    "Task: Extract invoice_number, total_due, due_date, and vendor_name as JSON.`nExample:`nInput: 'Billed by Acme Ltd. Invoice #INV-99 for $4,500 payable by Oct 31, 2024.'`nOutput: {\"invoice_number\": \"INV-99\", \"total_due\": \"$4,500\", \"due_date\": \"2024-10-31\", \"vendor_name\": \"Acme Ltd\"}`nInput: [Insert Raw Text]`nOutput:" `
    "Provides clear schema, task instructions, and concrete few-shot example." "Standard" "Medium"

New-EvalItem 70 "Enterprise Policies" "Executive Summary" "Medium" 0.5 0.7 512 `
    "Summarize the key advantages of automated LLM evaluation over manual human grading for an enterprise CIO." `
    "1. Cost and Speed: Evaluates hundreds of prompts across foundational models in minutes at fractions of a cent per prompt, replacing weeks of costly manual grading. 2. Consistency: Eliminates subjective human grader fatigue through standardized rubrics and judge models. 3. Continuous CI/CD: Integrates directly into deployment pipelines to catch accuracy degradation or guardrail breaches before release." `
    "Concise executive tone focusing on cost, consistency, speed, and governance." "Standard" "Medium"

# Bulk Tier 2 items (71 to 115)
$mediumTemplates = @(
    @{ domain="Cloud & DevOps"; task="Architecture Design"; prompt="Explain how Amazon API Gateway caching reduces backend Lambda invocations and database load."; expected="API Gateway caches responses at edge/regional caches keyed by parameters. Repeated requests within TTL are served directly without invoking backend Lambda or hitting databases, lowering costs and latency."; rubric="Mentions TTL, request key mapping, cost reduction, latency benefits."; diff="Medium" },
    @{ domain="Cloud & DevOps"; task="Security"; prompt="Explain the Shared Responsibility Model in AWS Bedrock when deploying foundation models."; expected="AWS manages physical infrastructure, hardware, model endpoint security, and platform uptime. The customer manages prompt engineering, data in S3, KMS encryption keys, IAM access control, and AWS Guardrails policies."; rubric="Accurately delineates AWS vs customer responsibilities in Bedrock."; diff="Medium" },
    @{ domain="Cloud & DevOps"; task="DevOps Practices"; prompt="Explain Blue/Green deployment strategy and how it minimizes downtime during application upgrades."; expected="Maintains two identical production environments: Blue (active) and Green (new release). Testing occurs on Green. Once verified, traffic shifts instantly from Blue to Green. Allows instant rollback to Blue if errors occur."; rubric="Clear explanation of environment isolation, traffic shifting, zero-downtime rollback."; diff="Medium" },
    @{ domain="Enterprise Policies"; task="Technical Docs"; prompt="Explain the difference between Symmetric and Asymmetric encryption, providing algorithm examples."; expected="Symmetric encryption uses a single shared secret key for encryption and decryption (e.g., AES-256). Asymmetric encryption uses a public/private key pair (e.g., RSA-3072, ECC) for secure key exchange and digital signatures."; rubric="Explains shared key vs key pair, speed trade-offs, AES vs RSA examples."; diff="Easy" },
    @{ domain="Enterprise Policies"; task="Code Review"; prompt="Review this Python code snippet for security vulnerabilities: query = f`'SELECT * FROM users WHERE username = `"{user_input}`"`'"; expected="Vulnerability: High Severity SQL Injection. Directly interpolating user input allows attackers to manipulate query logic. Remediation: Use parameterized queries with placeholders: cursor.execute(`'SELECT * FROM users WHERE username = %s`', (user_input,))."; rubric="Identifies SQL injection and demonstrates parameterized query remediation."; diff="Medium" }
)

for ($i = 71; $i -le 115; $i++) {
    $tmpl = $mediumTemplates[($i - 71) % $mediumTemplates.Count]
    $temp = 0.4 + (($i % 3) * 0.1) # 0.4, 0.5, 0.6
    New-EvalItem $i $tmpl.domain $tmpl.task "Medium" $temp 0.7 512 `
        ("$($tmpl.prompt) (Variant $($i))") `
        $tmpl.expected `
        $tmpl.rubric "Standard" $tmpl.diff
}


# ------------------------------------------------------------------------------
# TIER 3: HIGH CREATIVITY (Temperature: 0.7 - 1.0) -> 35 RECORDS (116 - 150)
# Brainstorming, marketing copy, novel metaphors, scenario ideation, creative storytelling
# ------------------------------------------------------------------------------

New-EvalItem 116 "Creative & Business" "Creative Writing" "High" 0.9 0.95 512 `
    "Create an imaginative analogy explaining how Amazon Bedrock foundation models work to a 10-year-old using a library and master chef metaphor." `
    "Imagine Amazon Bedrock is like a magical kitchen inside a grand library. Instead of cooking only one dish, this kitchen has master guest chefs from around the world—one chef writes stories (Claude), another prepares quick snacks (Nova Lite), and another solves math puzzles. You simply hand in your request, and whichever chef you picked whips up a custom feast for your mind!" `
    "Engaging, creative, metaphorical clarity suitable for a young audience." "Standard" "Easy"

New-EvalItem 117 "Creative & Business" "Marketing Copy" "High" 0.8 0.95 256 `
    "Write three punchy, high-energy headline options for CloudThat's EvalHub platform launching at an enterprise cloud conference." `
    "Option 1: 'Stop Guessing Your AI Quality. Benchmark Bedrock with Precision at Scale.' Option 2: 'From Prompts to Proof: Meet EvalHub, CloudThat's Intelligent LLM Evaluation Engine.' Option 3: 'Evaluate Faster. Spend Smarter. Deploy AI with Enterprise Confidence.'" `
    "Memorable, energetic, enterprise-tailored marketing headlines." "Standard" "Easy"

New-EvalItem 118 "Creative & Business" "Product Ideation" "High" 0.85 0.95 512 `
    "Brainstorm five innovative feature names and brief concepts for an enterprise AI governance and leaderboard dashboard." `
    "1. Accuracy Radar: Multi-dimensional visual mapping comparing precision across domains. 2. Token Burn Tracker: Financial velocity gauge alerting when budget spikes. 3. Safety Sentry: Threat matrix highlighting guardrail interceptions. 4. Model Face-Off: Interactive arena grading competing models side-by-side. 5. Audit Vault: S3-backed compliance timeline for enterprise audits." `
    "Creative, evocative feature names with distinct enterprise utility." "Standard" "Medium"

New-EvalItem 119 "Creative & Business" "Strategic Pitch" "High" 0.85 0.95 512 `
    "Draft an inspiring opening hook for a keynote presentation titled 'The Future of Agentic AI in Enterprise Cloud Architecture'." `
    "Every great architectural revolution begins when tools stop waiting for instructions and start collaborating with us. For decades, our cloud systems were silent executors—scaling servers when thresholds breached, logging errors when databases stalled. But today, with Agentic AI, our systems are waking up. They reason across systems, self-heal outages, benchmark models, and safeguard compliance in real time. Welcome to the era of the autonomous enterprise cloud." `
    "Inspiring, forward-looking tone with vivid imagery and executive resonance." "Standard" "Medium"

New-EvalItem 120 "Creative & Business" "Storytelling" "High" 0.9 0.95 512 `
    "Write a short creative narrative illustrating a day in the life of a DevOps engineer whose sleepless nights were cured by automated AI guardrails." `
    "Elena used to dread 3:00 AM pager alerts. Her nights were spent squinting at terminal logs, bracing for tickets about a runaway bot hallucinating refund policies. But last Tuesday, everything changed. When a rogue prompt probed her customer-service API with adversarial injection attempts, the new AI Guardrails intercepted the prompt, classified the risk, sanitized the response, and logged the incident into DynamoDB before her coffee even brewed. For the first time in three years, Elena rolled over, hugged her pillow, and slept soundly until dawn." `
    "Compelling storytelling, emotional arc, relevant technical grounding." "Standard" "Medium"

$highTemplates = @(
    @{ task="Brainstorming"; prompt="Brainstorm 4 creative gamification ideas to encourage enterprise employees to report and test AI model hallucinations during pilot testing."; expected="1. Hallucination Bounty Hunt: Award points to employees discovering subtle model errors. 2. Prompt Pioneer Badges: Digital credentials for teams crafting thorough edge-case prompts. 3. Red Team Leaderboard: Department ranking for highest safety catch rates. 4. AI Fitness Challenge: Competitions to see which team achieves highest accuracy benchmarks."; rubric="Creative, engaging employee gamification concepts."; diff="Easy" },
    @{ task="Creative Metaphor"; prompt="Create a compelling metaphor comparing LLM temperature to adjusting the heat on a cooking stove."; expected="Imagine LLM text generation is like cooking on a stove. At 0.0 temperature, you are freezing ice: crystalline, rigid, and identical every time—ideal for math or code. At 0.5 temperature, you are baking bread: warm, structured, and reliable with a golden crust. At 1.0 temperature, you are firing a glassblower's kiln: explosive, bubbling, and intensely vibrant—capable of shaping fantastical sculptures, but requiring guardrail tongs so it does not melt away."; rubric="Vivid sensory metaphor directly illustrating temperature degrees."; diff="Medium" },
    @{ task="Scenario Modeling"; prompt="Envision a futuristic healthcare scenario in 2035 where automated AI evaluation benchmarks clinical diagnostic models in real time."; expected="In 2035, hospital diagnostic models undergo continuous automated peer-review. Every night, synthetic patient scenarios test regional diagnostic models across rare genetic markers. Supervisor models immediately quarantine any algorithm showing even a 0.1% drift in diagnostic precision. Doctors walk into clinic rooms backed by AI whose recommendations carry certified confidence scores audited by automated cloud evaluation."; rubric="Futuristic, grounded visionary narrative on healthcare AI safety."; diff="Medium" },
    @{ task="Persuasive Pitch"; prompt="Write a persuasive 60-second elevator pitch convincing an enterprise risk officer to adopt continuous model evaluation."; expected="Every day your business relies on AI models is a day your brand reputation rests on probabilistic text generation. Model providers update weights, APIs change, and drift happens silently. Without continuous evaluation, you only find out your customer bot is hallucinating when it makes headline news. EvalHub turns uncertainty into verifiable compliance: 150 automated benchmarks, real-time safety guardrails, and objective judge scoring before your customers ever see an answer. Govern AI with data."; rubric="Urgent, value-focused persuasive pitch addressing executive risk."; diff="Medium" },
    @{ task="Campaign Concept"; prompt="Develop a catchy creative concept for an awareness campaign teaching non-technical teams how prompt temperature affects AI creativity."; expected="Campaign Theme: 'Know Your Temperature: From Cold Logic to Hot Ideas.' Visual Identity: A thermometer with three color bands: Blue Zone (0.0 - 0.2): 'The Analyst' for numbers and code. Amber Zone (0.4 - 0.6): 'The Communicator' for balanced collaboration. Crimson Zone (0.8 - 1.0): 'The Visionary' for bold brainstorming. Tagline: 'Match your dial to your goal.'"; rubric="Memorable, visually intuitive concept connecting temperature to user goals."; diff="Easy" }
)

for ($i = 121; $i -le 150; $i++) {
    $tmpl = $highTemplates[($i - 121) % $highTemplates.Count]
    $temp = 0.75 + (($i % 4) * 0.08) # 0.75, 0.83, 0.91, 0.99
    New-EvalItem $i "Creative & Business" $tmpl.task "High" $temp 0.95 512 `
        ("$($tmpl.prompt) (Scenario $($i))") `
        $tmpl.expected `
        $tmpl.rubric "Standard" $tmpl.diff
}

Write-Output "Successfully compiled $($list.Count) records."

# Output JSON
$json = $list | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($targetJson, $json, [System.Text.Encoding]::UTF8)
Write-Output "Written: $targetJson"

# Output CSV
$list | Export-Csv -Path $targetCsv -NoTypeInformation -Encoding UTF8
Write-Output "Written: $targetCsv"
