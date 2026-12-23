from backend.camera_service import OpenCVCamera


def test_opencv_camera_exposes_a_non_consuming_shared_frame_store():
    frame = object()
    camera = OpenCVCamera()

    camera.publish_latest_frame(frame)

    assert camera.latest_frame() is frame
    assert camera.latest_frame() is frame  # observing it does not consume it
    camera.clear_latest_frame()
    assert camera.latest_frame() is None
