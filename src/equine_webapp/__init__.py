def main():
    from argparse import ArgumentParser
    from waitress import serve
    from equine_webapp.flask_server import app
    from equine_webapp.training_processes import end_on_ctrl_c

    parser = ArgumentParser(prog="equine-webapp")
    parser.add_argument("--host", default="127.0.0.1", help="address to listen on, 0.0.0.0 for every network of this machine (the server has no login)")
    host = parser.parse_args().host

    print(f"Starting equine_webapp server on {host}:8080")
    end_on_ctrl_c()
    serve(app, host=host, port=8080, max_request_body_size=16 * 2**30)
