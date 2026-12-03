curl -s -o /tmp/req.json https://raw.githubusercontent.com/Rainbyte-Studio/alongby/ai-smoke/smoke/req.json
curl -s -X POST -H "Authorization: Bearer $(gcloud auth print-access-token)" -H 'Content-Type: application/json' \
 "https://aiplatform.eu.rep.googleapis.com/v1/projects/alongby/locations/eu/publishers/google/models/gemini-3.5-flash:generateContent" \
 -d @/tmp/req.json | python3 -c "import sys,json; d=json.load(sys.stdin); p=d['candidates'][0]['content']['parts']; t=''.join(x.get('text','') for x in p if not x.get('thought')); print(json.dumps(json.loads(t),indent=1)); print(d.get('usageMetadata'))"
