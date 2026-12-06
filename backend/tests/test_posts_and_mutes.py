from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_posts_like_comments_and_pagination_contract():
    created = client.post('/v1/posts', json={
        'title': 'The long way round',
        'caption': 'Started at Perch, ended somewhere none of us planned.',
        'media_urls': ['https://cdn.example.test/night-1.jpg'],
        'sealed': True,
    })
    assert created.status_code == 200
    post = created.json()
    assert post['sealed'] is True
    assert len(post['media']) == 1

    liked = client.post(f"/v1/posts/{post['id']}/like")
    assert liked.status_code == 200 and liked.json()['liked'] is True
    comment = client.post(f"/v1/posts/{post['id']}/comments", json={'body': 'This night was chaos.'})
    assert comment.status_code == 200
    listed = client.get(f"/v1/posts/{post['id']}/comments")
    assert listed.status_code == 200 and listed.json()['items'][0]['body'] == 'This night was chaos.'
    assert client.get('/v1/posts').status_code == 200


def test_mute_lifecycle_contract():
    target = 'mute-target-1'
    muted = client.post('/v1/mutes', json={'target_id': target})
    assert muted.status_code == 200 and muted.json()['muted'] is True
    assert target in client.get('/v1/mutes').json()['items']
    unmuted = client.delete(f'/v1/mutes/{target}')
    assert unmuted.status_code == 200 and unmuted.json()['muted'] is False
    assert target not in client.get('/v1/mutes').json()['items']
