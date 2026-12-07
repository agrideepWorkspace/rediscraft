INSERT INTO categories (id, name, slug, active) VALUES
('11111111-1111-1111-1111-111111111101', 'Music', 'music', TRUE),
('11111111-1111-1111-1111-111111111102', 'Sports', 'sports', TRUE),
('11111111-1111-1111-1111-111111111103', 'Theatre', 'theatre', TRUE),
('11111111-1111-1111-1111-111111111104', 'Conferences', 'conferences', TRUE),
('11111111-1111-1111-1111-111111111105', 'Festivals', 'festivals', TRUE);

INSERT INTO venues (id, name, city, address, timezone, description) VALUES
('22222222-2222-2222-2222-222222222201', 'Elbphilharmonie Grand Hall', 'Hamburg', 'Platz der Deutschen Einheit 4, 20457 Hamburg', 'Europe/Berlin', 'Acoustically engineered concert hall featuring terraced timber balconies.'),
('22222222-2222-2222-2222-222222222202', 'Nordic Tech Forum Auditorium', 'Stockholm', 'Kungsgatan 44, 111 35 Stockholm', 'Europe/Stockholm', 'Modern architectural keynote theatre built for engineering summits.'),
('22222222-2222-2222-2222-222222222203', 'Metro Arena Court', 'Chicago', '1901 W Madison St, Chicago, IL 60612', 'America/Chicago', 'Premier indoor championship arena with steep sightline bowls.'),
('22222222-2222-2222-2222-222222222204', 'Royal Lyric Playhouse', 'London', 'Shaftesbury Ave, Soho, London W1D 7ES', 'Europe/London', 'Historic West End dramatic theatre with stalls and dress circle.');

INSERT INTO venue_sections (id, venue_id, name, sort_order) VALUES
('33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222201', 'Orchestra Pit', 1),
('33333333-3333-3333-3333-333333333302', '22222222-2222-2222-2222-222222222201', 'Grand Balcony', 2),
('33333333-3333-3333-3333-333333333303', '22222222-2222-2222-2222-222222222202', 'Main Floor', 1),
('33333333-3333-3333-3333-333333333304', '22222222-2222-2222-2222-222222222202', 'Upper Mezzanine', 2),
('33333333-3333-3333-3333-333333333305', '22222222-2222-2222-2222-222222222203', 'Courtside VIP', 1),
('33333333-3333-3333-3333-333333333306', '22222222-2222-2222-2222-222222222203', 'Lower Bowl', 2),
('33333333-3333-3333-3333-333333333307', '22222222-2222-2222-2222-222222222204', 'Stalls', 1),
('33333333-3333-3333-3333-333333333308', '22222222-2222-2222-2222-222222222204', 'Dress Circle', 2);

INSERT INTO events (id, category_id, venue_id, title, slug, description, starts_at, ends_at, status, hero_image_url, access_notes) VALUES
('44444444-4444-4444-4444-444444444401', '11111111-1111-1111-1111-111111111101', '22222222-2222-2222-2222-222222222201', 'Northern Philharmonic: Winter Nocturne', 'northern-philharmonic-winter-nocturne', 'An evening performance of contemporary orchestral works and Mahler''s Fifth Symphony inside the Grand Hall.', '2026-12-18T19:30:00Z', '2026-12-18T22:00:00Z', 'PUBLISHED', '/src/assets/images/event_symphony_hall_1796494551641.jpg', 'Doors open 60 minutes prior. Step-free elevator access to all tiers.'),
('44444444-4444-4444-4444-444444444402', '11111111-1111-1111-1111-111111111104', '22222222-2222-2222-2222-222222222202', 'Distributed Systems Summit Europe', 'distributed-systems-summit-europe', 'Deep-dive architecture keynotes covering consensus, PostgreSQL internals, Redis caching topologies, and real-time protocols.', '2026-12-22T09:00:00Z', '2026-12-22T18:00:00Z', 'PUBLISHED', '/src/assets/images/event_tech_conference_1796494552372.jpg', 'Badge pickup starts at 08:00. Live captioning available in Main Floor.'),
('44444444-4444-4444-4444-444444444403', '11111111-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222203', 'Midwest Invitational Tip-Off Finals', 'midwest-invitational-tipoff-finals', 'Championship showdown under the bright lights of Metro Arena Court featuring top collegiate rivalries.', '2026-12-28T20:00:00Z', '2026-12-28T23:00:00Z', 'PUBLISHED', '/src/assets/images/event_arena_basketball_1796494552256.jpg', 'Clear bag policy enforced. Mobile pass scanning at Gates A–D.'),
('44444444-4444-4444-4444-444444444404', '11111111-1111-1111-1111-111111111103', '22222222-2222-2222-2222-222222222204', 'The Glass Meridian — Premiere', 'the-glass-meridian-premiere', 'Limited-run West End stage drama exploring memory, architecture, and human resilience with bespoke sculptural staging.', '2027-01-09T19:00:00Z', '2027-01-09T21:45:00Z', 'PUBLISHED', '/src/assets/images/event_theatre_stage_1796494553053.jpg', 'Latecomers seated during interval. Hearing loop active in Stalls.'),
('44444444-4444-4444-4444-444444444405', '11111111-1111-1111-1111-111111111105', '22222222-2222-2222-2222-222222222201', 'Solstice Sound & Light Open Air', 'solstice-sound-light-open-air', 'Full-day twilight indie and electronic festival showcasing live bands and spatial stage design.', '2027-01-16T15:00:00Z', '2027-01-16T23:30:00Z', 'PUBLISHED', '/src/assets/images/event_summer_festival_1796494552832.jpg', 'All-weather amphitheater seating. Re-entry allowed with wristband.');

-- Generate structured seats for each venue section and map them to published events
INSERT INTO seats (section_id, row_label, seat_number, seat_type, price, currency)
SELECT s.id, r.row_label, n.seat_num::text,
       CASE WHEN s.sort_order = 1 AND r.row_label = 'A' THEN 'VIP' ELSE 'STANDARD' END,
       CASE WHEN s.sort_order = 1 AND r.row_label = 'A' THEN 145.00
            WHEN s.sort_order = 1 THEN 95.00
            ELSE 65.00 END,
       'USD'
FROM venue_sections s
CROSS JOIN (VALUES ('A'), ('B'), ('C')) AS r(row_label)
CROSS JOIN generate_series(1, 6) AS n(seat_num);

INSERT INTO event_seats (event_id, seat_id, status)
SELECT e.id, st.id, 'AVAILABLE'
FROM events e
JOIN venue_sections vs ON vs.venue_id = e.venue_id
JOIN seats st ON st.section_id = vs.id;
