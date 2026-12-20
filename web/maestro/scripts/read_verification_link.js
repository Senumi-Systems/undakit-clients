const response = http.get('http://localhost:8025/api/v1/messages');
if (!response.ok) {
  throw new Error('Could not read the local verification mailbox');
}

const mailbox = json(response.body);
const targetEmail = String(email || '').toLowerCase();
const message = (mailbox.messages || []).find((candidate) =>
  (candidate.To || []).some((recipient) => String(recipient.Address || '').toLowerCase() === targetEmail)
);
if (!message) {
  throw new Error('No verification email arrived for the signup address');
}

const detailResponse = http.get(`http://localhost:8025/api/v1/message/${encodeURIComponent(message.ID)}`);
if (!detailResponse.ok) {
  throw new Error('Could not read the verification email body');
}
const detail = json(detailResponse.body);
const body = `${detail.Text || ''}\n${detail.HTML || ''}`;
const verificationUrl = body.match(/http:\/\/localhost:5174\/verify#token=[A-Za-z0-9_-]+/)?.[0];
if (!verificationUrl) {
  throw new Error('The verification email did not include a local verification link');
}

output.verificationUrl = verificationUrl;
