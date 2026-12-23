import { PageFrame } from "@/components/PageFrame";
import { getMeetings } from "@/lib/os-data";
import { sourceConnected } from "@/lib/sources";

export const dynamic = "force-dynamic";

export default async function MeetingsPage() {
  const meetings = await getMeetings();
  return (
    <PageFrame path="/meetings">
      <div className="page-head">
        <div>
          <h1>Meetings</h1>
          <p className="sub">Fathom call notes. Calendar and HighLevel meetings appear when those sources are connected.</p>
        </div>
      </div>
      {!sourceConnected("fathom") ? <div className="banner">Fathom is not connected.</div> : null}
      {!sourceConnected("calendar") ? <div className="banner">Google Calendar is not connected.</div> : null}
      {!sourceConnected("highlevel") ? <div className="banner">HighLevel is not connected.</div> : null}
      <div className="plain-list">
        {meetings.map((meeting) => (
          <div className="plain-row" key={meeting.id}>
            <div>
              <strong>{meeting.title ?? "Meeting"}</strong>
              <div className="note">{meeting.summary ?? "No notes loaded"}</div>
            </div>
            {meeting.url ? <a href={meeting.url} target="_blank" rel="noreferrer">Open</a> : null}
          </div>
        ))}
      </div>
    </PageFrame>
  );
}
